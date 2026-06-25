use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

declare_id!("DYUydX6wKUEVMN4EAaNatCPk9dvrAiEx2Cu8fcEtmZNy");

/// reward_rate is scaled by 1e9: rewards = staked * reward_rate * seconds / 1e9
const RATE_PRECISION: u128 = 1_000_000_000;

#[program]
pub mod staking {
    use super::*;

    /// Create the staking pool and its PDA-owned token vault.
    pub fn initialize_pool(ctx: Context<InitializePool>, reward_rate: u64) -> Result<()> {
        let pool = &mut ctx.accounts.pool;
        pool.authority = ctx.accounts.authority.key();
        pool.staking_mint = ctx.accounts.staking_mint.key();
        pool.vault = ctx.accounts.vault.key();
        pool.reward_rate = reward_rate;
        pool.total_staked = 0;
        pool.bump = ctx.bumps.pool;
        Ok(())
    }

    /// Stake `amount` tokens into the vault.
    pub fn stake(ctx: Context<ModifyStake>, amount: u64) -> Result<()> {
        require!(amount > 0, StakeError::ZeroAmount);
        let now = Clock::get()?.unix_timestamp;
        let rate = ctx.accounts.pool.reward_rate;

        let user = &mut ctx.accounts.user_stake;
        accrue(user, rate, now);

        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.user_token.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.owner.to_account_info(),
                },
            ),
            amount,
        )?;

        let user = &mut ctx.accounts.user_stake;
        user.owner = ctx.accounts.owner.key();
        user.amount = user.amount.checked_add(amount).unwrap();
        ctx.accounts.pool.total_staked =
            ctx.accounts.pool.total_staked.checked_add(amount).unwrap();
        Ok(())
    }

    /// Withdraw `amount` of staked tokens from the vault.
    pub fn unstake(ctx: Context<ModifyStake>, amount: u64) -> Result<()> {
        require!(
            ctx.accounts.user_stake.amount >= amount,
            StakeError::InsufficientStake
        );
        let now = Clock::get()?.unix_timestamp;
        let rate = ctx.accounts.pool.reward_rate;

        let user = &mut ctx.accounts.user_stake;
        accrue(user, rate, now);
        user.amount = user.amount.checked_sub(amount).unwrap();

        let mint = ctx.accounts.pool.staking_mint;
        let bump = ctx.accounts.pool.bump;
        let seeds: &[&[u8]] = &[b"pool", mint.as_ref(), &[bump]];
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault.to_account_info(),
                    to: ctx.accounts.user_token.to_account_info(),
                    authority: ctx.accounts.pool.to_account_info(),
                },
                &[seeds],
            ),
            amount,
        )?;

        ctx.accounts.pool.total_staked =
            ctx.accounts.pool.total_staked.checked_sub(amount).unwrap();
        Ok(())
    }

    /// Claim accrued rewards (paid from the vault).
    pub fn claim(ctx: Context<ModifyStake>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let rate = ctx.accounts.pool.reward_rate;

        let user = &mut ctx.accounts.user_stake;
        accrue(user, rate, now);
        let reward = user.pending;
        if reward == 0 {
            return Ok(());
        }
        user.pending = 0;

        let mint = ctx.accounts.pool.staking_mint;
        let bump = ctx.accounts.pool.bump;
        let seeds: &[&[u8]] = &[b"pool", mint.as_ref(), &[bump]];
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault.to_account_info(),
                    to: ctx.accounts.user_token.to_account_info(),
                    authority: ctx.accounts.pool.to_account_info(),
                },
                &[seeds],
            ),
            reward,
        )?;
        Ok(())
    }
}

/// Settle pending rewards for a user up to `now`, then stamp the timestamp.
fn accrue(user: &mut UserStake, reward_rate: u64, now: i64) {
    if user.last_update_ts > 0 && user.amount > 0 {
        let elapsed = (now - user.last_update_ts).max(0) as u128;
        let earned = (user.amount as u128) * (reward_rate as u128) * elapsed / RATE_PRECISION;
        user.pending = user.pending.saturating_add(earned as u64);
    }
    user.last_update_ts = now;
}

#[derive(Accounts)]
pub struct InitializePool<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + Pool::SIZE,
        seeds = [b"pool", staking_mint.key().as_ref()],
        bump
    )]
    pub pool: Account<'info, Pool>,
    pub staking_mint: Account<'info, Mint>,
    #[account(
        init,
        payer = authority,
        token::mint = staking_mint,
        token::authority = pool,
        seeds = [b"vault", pool.key().as_ref()],
        bump
    )]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
pub struct ModifyStake<'info> {
    #[account(mut, seeds = [b"pool", pool.staking_mint.as_ref()], bump = pool.bump)]
    pub pool: Account<'info, Pool>,
    #[account(
        init_if_needed,
        payer = owner,
        space = 8 + UserStake::SIZE,
        seeds = [b"user", pool.key().as_ref(), owner.key().as_ref()],
        bump
    )]
    pub user_stake: Account<'info, UserStake>,
    #[account(mut, address = pool.vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, constraint = user_token.mint == pool.staking_mint @ StakeError::WrongMint)]
    pub user_token: Account<'info, TokenAccount>,
    #[account(mut)]
    pub owner: Signer<'info>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[account]
pub struct Pool {
    pub authority: Pubkey,
    pub staking_mint: Pubkey,
    pub vault: Pubkey,
    pub reward_rate: u64,
    pub total_staked: u64,
    pub bump: u8,
}
impl Pool {
    pub const SIZE: usize = 32 + 32 + 32 + 8 + 8 + 1;
}

#[account]
pub struct UserStake {
    pub owner: Pubkey,
    pub amount: u64,
    pub pending: u64,
    pub last_update_ts: i64,
}
impl UserStake {
    pub const SIZE: usize = 32 + 8 + 8 + 8;
}

#[error_code]
pub enum StakeError {
    #[msg("Amount must be greater than zero")]
    ZeroAmount,
    #[msg("Insufficient staked balance")]
    InsufficientStake,
    #[msg("Token account mint does not match the pool")]
    WrongMint,
}

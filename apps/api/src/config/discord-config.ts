import { registerAs } from '@nestjs/config';

/**
 * Discord incoming-webhook config for ops notifications (new-user signup alerts).
 * Unset URL means sends are skipped silently — mirroring the CI deploy
 * notification skip behavior — so dev/CI boots without Discord.
 */
export const discordConfig = registerAs('discord', () => ({
  webhookUrl: process.env.DISCORD_WEBHOOK_URL ?? '',
}));

export type DiscordConfig = ReturnType<typeof discordConfig>;

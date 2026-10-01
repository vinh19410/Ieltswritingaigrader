import { z } from 'zod';

/** Clerk `user.created` webhook payload (the fields this app consumes). */
export const clerkUserCreatedSchema = z.object({
  id: z.string(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  username: z.string().nullable(),
  email_addresses: z.array(
    z.object({
      id: z.string(),
      email_address: z.string(),
    }),
  ),
  primary_email_address_id: z.string().nullable(),
  created_at: z.number(),
});

export type ClerkUserCreated = z.infer<typeof clerkUserCreatedSchema>;

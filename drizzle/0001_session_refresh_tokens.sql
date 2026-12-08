PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_Session` (
	`id` text PRIMARY KEY NOT NULL,
	`shop` text NOT NULL,
	`state` text NOT NULL,
	`isOnline` integer DEFAULT false NOT NULL,
	`scope` text,
	`expires` text,
	`accessToken` text NOT NULL,
	`userId` blob,
	`firstName` text,
	`lastName` text,
	`email` text,
	`accountOwner` integer,
	`locale` text,
	`collaborator` integer,
	`emailVerified` integer,
	`refreshToken` text,
	`refreshTokenExpires` text
);
--> statement-breakpoint
-- Only copy legacy columns; new metadata starts NULL. The adapter represents
-- missing access tokens as an empty string (these sessions must reauthenticate).
INSERT INTO `__new_Session`("id", "shop", "state", "isOnline", "scope", "expires", "accessToken", "userId") SELECT "id", "shop", "state", "isOnline", "scope", "expires", COALESCE("accessToken", ''), "userId" FROM `Session`;--> statement-breakpoint
DROP TABLE `Session`;--> statement-breakpoint
ALTER TABLE `__new_Session` RENAME TO `Session`;--> statement-breakpoint
PRAGMA foreign_keys=ON;
-- Website admin, phase 1 (follow-up): the site's forms accept a request with an e-mail and no phone number (and the Zalo
-- Mini App the other way round), so a request needs a phone OR an e-mail, not always a phone.
-- Relaxes one column and adds one check; no row is changed or deleted. Safe to run twice.
ALTER TABLE "WebsiteLead" ALTER COLUMN "phone" DROP NOT NULL;
DO $$ BEGIN
  ALTER TABLE "WebsiteLead" ADD CONSTRAINT "WebsiteLead_contact_chk" CHECK ("phone" IS NOT NULL OR "email" IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

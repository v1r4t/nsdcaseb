-- Contact details captured at event registration.
-- email: lets guest registrations receive waitlist mail (members keep using
--        their account address; the worker stores it here too so the roster
--        has one column to read).
-- phone: required contact number; members are pre-filled from users.mobile.

ALTER TABLE registrations ADD COLUMN email TEXT;
ALTER TABLE registrations ADD COLUMN phone TEXT;

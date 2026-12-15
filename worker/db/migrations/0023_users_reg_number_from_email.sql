-- Derive the college registration number from the account email:
-- bl.sc.u4cse24001@bl.students.amrita.edu -> BL.SC.U4CSE24001
-- Only fills rows that never had one, so an OBy-edited value survives.

UPDATE users
SET reg_number = UPPER(substr(email, 1, instr(email, '@') - 1))
WHERE reg_number IS NULL OR reg_number = '';

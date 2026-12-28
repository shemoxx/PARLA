# Migrations

`parla_db.sql` already contains the complete, current schema, so there are no
migrations to run for a new installation.

When you change the schema later, add a numbered file here
(`001_add_something.sql`), run it on existing databases, and make the same
change in `parla_db.sql` so new installations get it too.

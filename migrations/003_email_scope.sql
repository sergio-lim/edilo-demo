alter table users drop constraint if exists users_email_key;
drop index if exists users_email_key;
create unique index if not exists users_email_demo_key on users (email, is_demo);

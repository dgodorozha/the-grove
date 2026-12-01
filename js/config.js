/* Colloquy settings. Anything in this file is public once the site is published.

   mode 'supabase' is the hosted site: real accounts, kept in the Supabase project named below. SETUP.md
   says what is already done and what is left to do. The key is the publishable one (it starts with
   sb_publishable_). It is meant to be public: what anyone may read or change is decided by the rules in
   supabase/schema.sql, not by keeping the key secret. Never put a secret key (sb_secret_) or a
   service_role key in this file.

   mode 'local' is the preview: every account, post and message is kept in the visitor's own browser,
   alongside the sample profiles. Nothing is sent anywhere except the profile lookups (OpenAlex) and
   institution lookups (ROR). */
window.COLLOQUY_CONFIG = {
  mode: 'supabase',

  supabaseUrl: 'https://rghvwlupjvbtznqrzpgc.supabase.co',
  supabaseKey: 'sb_publishable_P9ivC1s1L6tMeLpgDIGSOQ_LyKSL455',

  /* Optional. Signing in through orcid.org, once it is set up as a custom provider in the project
     (SETUP.md, Signing in with ORCID). Leave it empty and the site offers email only. */
  orcidProvider: '',    /* custom:orcid */

  /* Optional. A free OpenAlex key raises the daily lookup allowance. Only put a key here that you are
     content to share. */
  openAlexKey: ''
};

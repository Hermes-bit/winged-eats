import { createClient } from '@supabase/supabase-js';

window.WEAuthRecovery = new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery';
const client = createClient(
  'https://zcfdbgljcbtzlhmkiymd.supabase.co',
  'sb_publishable_VEk9v6ogNUmffZi9_4wNwQ_gMnmDta-',
);

window.WEAuth = client.auth;

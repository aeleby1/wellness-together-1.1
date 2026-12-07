window.WELLNESS_CONFIG = {
  url: 'https://rawfbjjgtaawajbihult.supabase.co',
  anonKey: 'sb_publishable_Jwyf-v5E4sf4j6vvbF3rqQ_dUP3BHOt'
};

// Cloudflare branch previews use the isolated staging database.
if (location.hostname.endsWith('.wellness-together-1-1.pages.dev')) {
  window.WELLNESS_CONFIG = {
    url: 'https://ntrnxvoexzoeopgxhwpu.supabase.co',
    anonKey: 'sb_publishable_7pDswr8aASxL2rPL8QGpzg_7WkRtSUY'
  };
}

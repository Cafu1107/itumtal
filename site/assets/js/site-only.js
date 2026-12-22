import { initHeader } from './site.js';
import { TURNSTILE_SITEKEY } from './common.js';

initHeader();

// The KVKK page mentions Turnstile only while the robot check is actually switched on.
if (TURNSTILE_SITEKEY) document.querySelectorAll('[data-turnstile]').forEach((el) => { el.hidden = false; });

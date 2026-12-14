// End-of-post call to action. Same copy and rules as the portfolio had: promise a specific, small deliverable,
// never a guarantee, and keep the reply-time line true.
export const CTA_REPLY_PROMISE = 'I reply personally, usually within 2 working days.'

export const CTA = {
  exposure: {
    eyebrow: 'Exposure check',
    gets: ['Whether you are affected, in plain words', 'The patch or workaround for your exact setup', 'What to check for signs of compromise'],
    send: 'the product, the version and how it is reachable (internet, VPN, internal)',
    button: 'Get my exposure check', subjectPrefix: 'Exposure check',
  },
  backend: {
    eyebrow: 'Backend review',
    gets: ['The most likely cause, from your logs or code', 'What I would change first and why', 'What to measure to know it worked'],
    send: 'the failing endpoint, job or webhook, and what you see when it fails',
    button: 'Ask for a review', subjectPrefix: 'Backend review',
  },
  auth: {
    eyebrow: 'Auth review',
    gets: ['The gaps in your current login or SSO design', 'The order I would fix them in', 'What to test before you ship'],
    send: 'how users sign in today and what you are about to change',
    button: 'Ask for an auth review', subjectPrefix: 'Auth review',
  },
}

/** Used when a post sets no `cta`, so every post gets one. */
export const DEFAULT_CTA = {
  variant: 'backend',
  hook: 'Have a similar problem in your system? Tell me what you are seeing and I will tell you where I would look first.',
}

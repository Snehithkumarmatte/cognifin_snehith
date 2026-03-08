// api/auth.js — handles ALL auth routes via query param ?action=
// login | logout | me | google | register
const { USERS }  = require('./_db');
const { sign, verify } = require('./_token');
const { setCors, handleOptions } = require('./_cors');

function makeEmptyPortfolio() {
  return { totalAssets:0, xirr:0, benchmarkXIRR:3.46, lastUpdated:new Date().toISOString().slice(0,10), mutualFunds:[], stocks:[], goals:[] };
}

module.exports = async (req, res) => {
  setCors(res);
  if (handleOptions(req, res)) return;

  const action = req.query.action;

  // ── GET /api/auth?action=me ──
  if (action === 'me') {
    const token = req.headers['x-session-id'];
    const user  = verify(token);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    return res.json({ user });
  }

  // ── POST /api/auth?action=logout ──
  if (action === 'logout') {
    return res.json({ success: true });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // ── POST /api/auth?action=login ──
  if (action === 'login') {
    const { username, password } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
    const user = USERS[username.toLowerCase()];
    if (!user || user.password !== password) return res.status(401).json({ error: 'Invalid username or password' });
    const payload = { id:user.id, username:user.username, name:user.name, plan:user.plan, exp:Date.now()+86400000 };
    return res.json({ success:true, sessionId:sign(payload), user:payload });
  }

  // ── POST /api/auth?action=register ──
  if (action === 'register') {
    const { firstName, lastName, username, email, city, password } = req.body || {};
    if (!firstName || !lastName || !username || !email || !password)
      return res.status(400).json({ error: 'All fields are required' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    if (!/^[a-zA-Z0-9_]+$/.test(username)) return res.status(400).json({ error: 'Username: letters, numbers, underscores only' });
    if (USERS[username.toLowerCase()]) return res.status(409).json({ error: 'Username already taken' });
    if (Object.values(USERS).find(u => u.email === email)) return res.status(409).json({ error: 'Email already registered — sign in instead' });
    const user = {
      id:'usr_'+Date.now(), username:username.toLowerCase(), password, authProvider:'local',
      name:firstName+' '+lastName, email, phone:'', city:city||'',
      joinedAt:new Date().toISOString().slice(0,10), plan:'starter',
      geminiKey:'', chatHistory:[], portfolio:makeEmptyPortfolio()
    };
    USERS[user.username] = user;
    const payload = { id:user.id, username:user.username, name:user.name, plan:user.plan, exp:Date.now()+86400000 };
    return res.json({ success:true, sessionId:sign(payload), user:payload });
  }

  // ── POST /api/auth?action=google ──
  if (action === 'google') {
    const { credential } = req.body || {};
    if (!credential) return res.status(400).json({ error: 'Google credential required' });
    try {
      const fetch = (await import('node-fetch')).default;
      const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${credential}`);
      const google = await r.json();
      if (google.error_description || !google.sub)
        return res.status(401).json({ error: 'Invalid Google token: ' + (google.error_description || 'unknown') });
      const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
      if (CLIENT_ID && google.aud !== CLIENT_ID)
        return res.status(401).json({ error: 'Token audience mismatch' });
      const { sub: googleId, email, name, picture } = google;
      let user = Object.values(USERS).find(u => u.googleId === googleId)
              || Object.values(USERS).find(u => u.email === email && u.authProvider === 'google');
      if (!user) {
        const username = 'g_' + googleId.slice(-10);
        user = {
          id:'ggl_'+googleId.slice(-10), username, password:null, authProvider:'google',
          googleId, name, email, picture:picture||'', phone:'', city:'',
          joinedAt:new Date().toISOString().slice(0,10), plan:'starter',
          geminiKey:'', chatHistory:[], portfolio:makeEmptyPortfolio()
        };
        USERS[username] = user;
      }
      user.name = name; user.picture = picture || user.picture;
      const payload = { id:user.id, username:user.username, name:user.name, plan:user.plan, picture:user.picture, exp:Date.now()+86400000 };
      return res.json({ success:true, sessionId:sign(payload), user:payload });
    } catch(err) {
      return res.status(500).json({ error: 'Google authentication failed: '+err.message });
    }
  }

  res.status(400).json({ error: 'Unknown action. Use ?action=login|logout|me|register|google' });
};

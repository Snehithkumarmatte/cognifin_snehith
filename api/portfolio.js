// api/portfolio.js — handles ALL portfolio routes via ?action=
// index | summary | goals | gemini-key
const { USERS } = require('./_db');
const { verify } = require('./_token');
const { setCors, handleOptions } = require('./_cors');

function auth(req, res) {
  const user = verify(req.headers['x-session-id']);
  if (!user) { res.status(401).json({ error:'Not authenticated' }); return null; }
  return user;
}

module.exports = (req, res) => {
  setCors(res);
  if (handleOptions(req, res)) return;
  const user = auth(req, res); if (!user) return;
  const u = USERS[user.username];
  const p = u.portfolio;
  const action = req.query.action;

  // GET /api/portfolio?action=index
  if (action === 'index' || !action) {
    return res.json(p);
  }

  // GET /api/portfolio?action=summary
  if (action === 'summary') {
    const mfTotal    = p.mutualFunds.reduce((a,f)=>a+f.value,0);
    const stockTotal = p.stocks.reduce((a,s)=>a+s.qty*s.cmp,0);
    const flagged    = p.mutualFunds.filter(f=>f.status==='flagged');
    const terAnnual  = p.mutualFunds.reduce((a,f)=>a+(f.value*f.ter/100),0);
    return res.json({
      totalAssets: p.totalAssets, mfTotal:Math.round(mfTotal), stockTotal:Math.round(stockTotal),
      xirr:p.xirr, benchmarkXIRR:p.benchmarkXIRR,
      alphaVsBenchmark:+(p.xirr-p.benchmarkXIRR).toFixed(2),
      flaggedFunds:flagged.length, terAnnual:Math.round(terAnnual), lastUpdated:p.lastUpdated
    });
  }

  // GET /api/portfolio?action=goals
  if (action === 'goals') {
    return res.json(p.goals);
  }

  // GET|PUT /api/portfolio?action=gemini-key
  if (action === 'gemini-key') {
    if (req.method === 'PUT') {
      const { key } = req.body || {};
      if (!key || !key.startsWith('AIza')) return res.status(400).json({ error:'Invalid Gemini API key' });
      u.geminiKey = key;
      return res.json({ success:true });
    }
    const k = u.geminiKey;
    return res.json({ hasKey:!!k, maskedKey:k ? 'AIza...'+k.slice(-4) : null });
  }

  res.status(400).json({ error:'Unknown action' });
};

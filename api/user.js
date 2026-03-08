// api/user.js — handles ALL user routes via ?action=profile|insights
const { USERS } = require('./_db');
const { verify } = require('./_token');
const { setCors, handleOptions } = require('./_cors');

module.exports = (req, res) => {
  setCors(res);
  if (handleOptions(req, res)) return;
  const user = verify(req.headers['x-session-id']);
  if (!user) return res.status(401).json({ error:'Not authenticated' });
  const u = USERS[user.username];
  const action = req.query.action;

  // GET|PUT /api/user?action=profile
  if (action === 'profile') {
    if (req.method === 'GET') {
      const { password, geminiKey, chatHistory, portfolio, ...safe } = u;
      return res.json({ ...safe, hasGeminiKey:!!geminiKey });
    }
    if (req.method === 'PUT') {
      ['name','email','phone','city'].forEach(k => { if (req.body?.[k]) u[k] = req.body[k]; });
      return res.json({ success:true });
    }
    return res.status(405).json({ error:'Method not allowed' });
  }

  // GET /api/user?action=insights
  if (action === 'insights') {
    const p = u.portfolio;
    const insights = [];
    const flagged = p.mutualFunds.filter(f=>f.status==='flagged');
    if (flagged.length > 0) {
      const v = flagged.reduce((a,f)=>a+f.value,0);
      insights.push({ type:'warning', icon:'⚠', title:`${flagged.length} funds flagged for poor performance`, body:`₹${v.toLocaleString('en-IN')} in funds with negative XIRR. Annual TER drag: ₹${Math.round(flagged.reduce((a,f)=>a+f.value*f.ter/100,0))}.`, action:'Review in Portfolio' });
    }
    const reg = p.mutualFunds.filter(f=>f.name.toLowerCase().includes('regular'));
    if (reg.length > 0) insights.push({ type:'warning', icon:'💸', title:`${reg.length} regular plan fund(s) detected`, body:`Regular plans cost 0.5–1.5% more TER than direct. ₹${Math.round(reg.reduce((a,f)=>a+f.value*0.01,0))}/yr avoidable.`, action:'Switch to Direct' });
    if (p.xirr > p.benchmarkXIRR) insights.push({ type:'success', icon:'✦', title:`Portfolio generating +${(p.xirr-p.benchmarkXIRR).toFixed(2)}% alpha`, body:`XIRR ${p.xirr}% beats benchmark by ${(p.xirr-p.benchmarkXIRR).toFixed(2)}%.`, action:null });
    return res.json(insights);
  }

  res.status(400).json({ error:'Unknown action. Use ?action=profile|insights' });
};

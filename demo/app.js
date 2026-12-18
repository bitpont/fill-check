const el = id => document.getElementById(id)
const put = (id, value) => { el(id).textContent = value ?? '—' }
const signed = n => !n || n[0]==='-' || /^0(?:\.0+)?$/.test(n) ? n : '+'+n
const titles = ['WETH → USDC', 'USDT → WBNB', 'Custom transfer']
const assets = ['USDC','WBNB','units']
let current, selection, lastExample=0, measured

function draw() {
  const reported=el('reported').value
  const result=checkFill({...current,reported})
  measured = result.net
  const label=assets[selection]
  const comparisons={above:'Received more than reported',below:'Received less than reported',
    match:'Reported amount matches',unverified:'Insufficient evidence',reverted:'Transaction reverted'}
  el('result').dataset.tone=result.status
  put('verdict', comparisons[result.status])
  put('difference', result.delta==null ? '—' : signed(result.delta)+' '+label)
  put('net',result.net==null ? '—' : result.net+' '+label)
  put('raw',signed(result.deltaRaw))
  put('bps',signed(result.bps))
  put('logs',result.matchedLogIndices?.join(', ') || '—')
  put('reason',result.reason || (result.reportedEqualsQuote ?
    'The reported output repeats the quote.' : 'Compared with the amount you entered.'))
  el('match').disabled=measured==null || measured.startsWith('-')
  put('receipt',JSON.stringify({result,input:{...current,reported}},null,2))
}

function setMode(n) {
  for(const [i,id] of ['base','bsc','custom'].entries())
    el(id).setAttribute('aria-pressed',String(n===i))
}
function select(n,custom) {
  current=custom ?? examples[n]
  selection=n
  if(n<2) lastExample=n
  el('editor').hidden=true
  el('workspace').hidden=false
  setMode(n)
  put('name',titles[n])
  put('token', 'Chain '+current.chainId)
  el('quoted').value=current.quoted ?? '—'
  el('reported').value=current.reported
  const hash=current.transactionHash
  put('tx',hash.slice(0,8)+'…'+hash.slice(-6))
  put('block',BigInt(current.receipt.blockNumber).toString())
  const url=['https://basescan.org/tx/','https://bscscan.com/tx/'][n]
  el('explorer').hidden=!url
  if(url) el('explorer').href=url+hash+'#eventlog'
  else el('explorer').removeAttribute('href')
  draw()
}
el('base').onclick=()=>select(0)
el('bsc').onclick=()=>select(1)
el('reset').onclick=()=>{el('reported').value=current.reported;draw()}
el('reported').oninput=draw
el('match').onclick=()=>{if(measured!=null){el('reported').value=measured;draw()}}
el('custom').onclick=()=>{
  setMode(2)
  put('problem','')
  el('workspace').hidden=true
  el('editor').hidden=false
  el('payload').value=JSON.stringify(current,null,2)
  el('payload').focus()
}
el('cancel').onclick=()=>select(selection,current)
el('apply').onclick=()=>{
  try {
    const text=el('payload').value
    if(text.length>2000000) throw Error('Use an input under two million characters.')
    const data=JSON.parse(text)
    const result=checkFill(data)
    if(result.status==='unverified' || result.status==='reverted') throw Error(result.reason || 'Unable to compare this receipt.')
    select(2,data)
  } catch(e) { put('problem',e instanceof SyntaxError ? 'Check that the input is valid JSON.' : e.message) }
}
select(lastExample)

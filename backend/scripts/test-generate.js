const fetch = require('node-fetch')

async function run(){
  const res = await fetch('http://localhost:4000/api/generate-pdf', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({site:{width:29,depth:16}, house:{width:10,depth:16}})})
  const json = await res.json()
  console.log(json)
}

run().catch(e=>console.error(e))

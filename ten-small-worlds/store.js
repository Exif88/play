/* store.js: the vote box. window.VOTES.send(ballot) stores one ballot, window.VOTES.results(key) reads them all.
   It only ever calls the two database functions of tools/votes.sql. The key below is made to be public: with it anybody
   can cast a vote and nothing else. Reading needs the private key from the link to votes.html. */
(function () {
  'use strict'
  const ADDRESS = 'https://ojlyvfewenqfnpdkpxre.supabase.co'
  const PUBLISHABLE = 'sb_publishable_YhZQMMqK9YjqSULbwWPIcg_n0TAaFCO'
  const PROJECT = 'ten-small-worlds', LIMIT = 10000

  async function call(name, args) {
    if (!ADDRESS || !PUBLISHABLE) throw new Error('The vote box is not connected')
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), LIMIT)
    try {
      const r = await fetch(`${ADDRESS}/rest/v1/rpc/${name}`, {
        method: 'POST', headers: { apikey: PUBLISHABLE, 'Content-Type': 'application/json' },
        body: JSON.stringify(args), cache: 'no-store', credentials: 'omit', signal: stop.signal,
      })
      const text = await r.text()
      if (!r.ok) throw new Error(`The vote box said no (${r.status}): ${text.slice(0, 200)}`)
      return text ? JSON.parse(text) : null
    } catch (e) {
      // no answer in time is a connection problem too, so it looks like the one fetch reports
      if (stop.signal.aborted) throw new TypeError('The vote box did not answer in time')
      throw e
    } finally { clearTimeout(timer) }
  }

  window.VOTES = {
    async send(ballot) { await call('cast_vote', { p_project: PROJECT, p_ballot: ballot }) },
    async results(key) { return call('vote_results', { p_project: PROJECT, p_key: key }) },
  }
})()

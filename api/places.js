// Same-origin endpoint for browsers where Photon omits CORS headers.
// Only forward the search text. Never forward browser credentials or headers.
module.exports = async function places(req, res) {
  const name = req.query.q
  if (req.method !== 'GET' || typeof name !== 'string' || !name.trim() || name.length > 160) {
    return res.status(400).json({features: []})
  }
  const url = new URL('https://photon.komoot.io/api/')
  url.searchParams.set('limit', '5')
  url.searchParams.set('q', name.trim())
  try {
    const result = await fetch(url, {
      signal: AbortSignal.timeout(5500),
      redirect: 'error',
      headers: {Accept: 'application/json', 'User-Agent': 'TravelPlanner/2.2 (itinerary map)'}
    })
    if (!result.ok) throw Error('Lookup failed')
    const {features} = await result.json()
    if (!Array.isArray(features)) throw Error('Invalid result')
    res.setHeader('Cache-Control', 'private, max-age=86400')
    return res.status(200).json({features: features.slice(0,5).map(f => ({
      properties: {name:f.properties?.name}, geometry:{coordinates:f.geometry?.coordinates}
    }))})
  } catch {
    return res.status(502).json({features: []})
  }
}

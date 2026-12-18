'use strict'
// Pure prototype policy; never use this client-side model as server authorization.
const FamilyAccess = (() => {
  const permissions = Object.freeze({
    owner: Object.freeze(['read','edit','invite','revoke','delete','transfer']),
    editor: Object.freeze(['read','edit']),
    viewer: Object.freeze(['read'])
  })
  function can(actor, trip, action) {
    if (!actor || !trip || typeof actor.id !== 'string' || !actor.id ||
        typeof trip.id !== 'string' || !trip.id || typeof trip.ownerId !== 'string' || !trip.ownerId) return false
    if (actor.id === trip.ownerId) return permissions.owner.includes(action)
    const membership = Array.isArray(trip.members) && trip.members.find(m =>
      m && m.userId === actor.id && m.tripId === trip.id && m.status === 'active')
    if (!membership || !['editor','viewer'].includes(membership.role)) return false
    return permissions[membership.role].includes(action)
  }
  return Object.freeze({can})
})()
if (typeof module !== 'undefined') module.exports = FamilyAccess

# Security context: <organisation or repository name>

## <Values that your proxies or gateways set>
Signals: replace_me, replace_me_too
- <The headers or fields that a proxy sets, overwrites, or removes, and the requests on which it does not.> Does the code read such a value only on a path where the proxy sets it?

## <Internal channels that carry identity>
Signals: replace_me, replace_me_too
- <The internal calls, queues, or metadata that carry a user, tenant, or service identity.> Can a party with less trust set this value on any path?

## <Token and permission model>
Signals: replace_me, replace_me_too
- <The principal types, the resource scopes, and the place where each route is mapped to a permission.> Does the code check the permission that the map gives for this route and resource?

## <Severity rules for shared systems>
Signals: replace_me, replace_me_too
- <How to rate a defect in a process or store that more than one tenant shares.> Which tenants does the result reach?

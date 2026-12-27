// Only rated browser and load fixtures simulate clients on separate networks.
// The regular server always derives its key from the connected socket.
import {randomUUID} from 'node:crypto'
import {sessionToken} from '../src/server/accounts.js'
import {serve} from '../src/server/server.js'
if(process.env.PORT!=='0'||!process.env.TWIVLET_DB||process.argv[2])throw Error('Disposable server required')
serve(req=>sessionToken(req.headers)??randomUUID())

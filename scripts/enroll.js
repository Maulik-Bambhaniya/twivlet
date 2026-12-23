import {openDatabase} from '../src/server/database.js'
import {enroll} from '../src/server/operations.js'
if(!process.stdout.isTTY)throw Error('Run enrollment directly in your private terminal.')
const db=openDatabase()
const role=process.argv[2]
const {password,secret}=await enroll(db,role)
console.log('Store this password in your password manager and add the setup key to an authenticator app (TOTP, 6 digits, 30 seconds).')
console.log('Role',role,'\nPassword',password,'\nAuthenticator setup key',secret)
db.close()

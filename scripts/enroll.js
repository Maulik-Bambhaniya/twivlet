import {openDatabase} from '../src/server/database.js'
import {enroll} from '../src/server/operations.js'
import QRCode from 'qrcode'
import {TOTP,Secret} from 'otpauth'
if(!process.stdout.isTTY)throw Error('Run enrollment directly in your private terminal.')
const db=openDatabase()
const role=process.argv[2]
const {password,secret}=await enroll(db,role,{rotate:process.argv[3]==='--rotate'})
db.close()
const issuer=process.env.TWIVLET_BETA==='1'?'Twivlet Beta':'Twivlet'
const otp=new TOTP({issuer,label:role,secret:Secret.fromBase32(secret)})
console.log('Keep this terminal private. Save the password and setup key securely.')
console.log('In your authenticator app, add an account and scan this QR code.')
console.log(await QRCode.toString(otp.toString(),{type:'terminal',small:true}))
console.log('Manual setup key (time-based)',secret)
console.log('Role',role,'\nPassword',password)
console.log('Sign in with the password and the current six-digit code from the app. The code changes every 30 seconds.')

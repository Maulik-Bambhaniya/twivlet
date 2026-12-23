// Loaded before either the game server or operator enrollment.
import {mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const directory=new URL('../data/',import.meta.url)
mkdirSync(directory,{recursive:true})
process.env.TWIVLET_DB=fileURLToPath(new URL('beta.sqlite',directory))
process.env.TWIVLET_BETA='1'
process.env.PORT='4174'
delete process.env.SUPABASE_URL
delete process.env.SUPABASE_PUBLISHABLE_KEY
delete process.env.TWIVLET_TEST_FLASH

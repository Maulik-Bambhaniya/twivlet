import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const entry=fileURLToPath(new URL('../../src/server/server.js',import.meta.url))

export function startServer(database=':memory:',options={},independentNetworks=false){
  const script=independentNetworks?fileURLToPath(new URL('../independent-networks.js',import.meta.url)):entry
  return spawn(process.execPath,[script],{
    env:{...process.env,SUPABASE_URL:'',SUPABASE_PUBLISHABLE_KEY:'',TWIVLET_TEST_FLASH:'0',...options,PORT:'0',TWIVLET_DB:database},
    stdio:['ignore','pipe','inherit']
  })
}

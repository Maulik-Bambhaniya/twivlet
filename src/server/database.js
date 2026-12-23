import {mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {DatabaseSync} from 'node:sqlite'

export function openDatabase(){
  if(process.env.TWIVLET_DB)return new DatabaseSync(process.env.TWIVLET_DB)
  const directory=new URL('../../data/',import.meta.url)
  mkdirSync(directory,{recursive:true})
  return new DatabaseSync(fileURLToPath(new URL('twivlet.sqlite',directory)))
}

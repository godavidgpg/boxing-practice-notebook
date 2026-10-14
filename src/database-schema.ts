export function upgradeDatabase(d:IDBDatabase){
  for(const name of ['sessions','samples','workouts'])if(!d.objectStoreNames.contains(name))d.createObjectStore(name,{keyPath:'id'});
}

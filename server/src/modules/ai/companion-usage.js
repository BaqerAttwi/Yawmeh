import {today} from '../../../../shared/domain.js';
export const companionUsageSQL='CREATE TABLE IF NOT EXISTS `companion_usage` (\n `scope` VARCHAR(100) PRIMARY KEY,\n `requests` INT UNSIGNED NOT NULL DEFAULT 0\n) ENGINE=InnoDB';

export async function launchAIStatus(db){
 const day=today(process.env.TIMEZONE||'Asia/Beirut');
 const [rows]=await db.query('SELECT scope,requests FROM companion_usage WHERE scope IN (?,?,?)',[`day:${day}`,`day:chat:${day}`,`day:receipt:${day}`]);
 const counts=Object.fromEntries(rows.map(row=>[row.scope,Number(row.requests)]));
 return {day,total:counts[`day:${day}`]||0,chat:counts[`day:chat:${day}`]||0,receipt:counts[`day:receipt:${day}`]||0};
}

// Reserve before contacting Google. Attempts remain counted after failures so
// retries, concurrent calls and process restarts cannot bypass the allowance.
export function mysqlCompanionUsage(db){return {async reserve(userId,day,{daily,monthly},kind){
 const connection=await db.getConnection();
 try{
  await connection.beginTransaction();
  const scopes=[[`month:${day.slice(0,7)}`,monthly],[`user:${userId}:${day}`,daily]];
  if(kind){
   const [[settings]]=await connection.query('SELECT chat_daily,receipt_daily,global_daily FROM launch_settings WHERE id=1');
   scopes.splice(1,1,[`day:${day}`,settings?.global_daily??100],[`day:${kind}:${day}`,5000],[`user:${userId}:${kind}:${day}`,settings?.[`${kind}_daily`]??daily]);
  }
  for(const [scope,limit] of scopes){
   await connection.query('INSERT IGNORE INTO companion_usage(scope,requests) VALUES(?,0)',[scope]);
   const [[row]]=await connection.query('SELECT requests FROM companion_usage WHERE scope=? FOR UPDATE',[scope]);
   if(row.requests>=limit){
    await connection.rollback();
    return kind?{scope:scope.startsWith('month:')?'month':scope.startsWith('user:')?kind:'workspace',limit}:false;
   }
   await connection.query('UPDATE companion_usage SET requests=requests+1 WHERE scope=?',[scope]);
  }
  await connection.commit();return true;
 }catch(error){await connection.rollback();throw error;}finally{connection.release();}
}};}

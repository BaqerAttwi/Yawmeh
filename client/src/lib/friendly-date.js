import {workspaceText} from './workspace-text.js';
import {addDays} from '../../../shared/planner.js';

const dates={
 en:new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}),
 ar:new Intl.DateTimeFormat('ar-LB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}),
};

export function friendlyDate(date,current,language){
 if(!date)return '';
 const t=workspaceText(language);
 if(date===current)return t('Today');
 if(date===addDays(current,1))return t('Tomorrow');
 const value=new Date(date+'T12:00:00Z');
 if(!Number.isFinite(+value))return date;
 return (language==='ar'?dates.ar:dates.en).format(value).replace(',','');
}

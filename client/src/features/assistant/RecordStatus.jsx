import React from 'react';
import {BadgeCheck,FileText,HardDrive} from 'lucide-react';
import {workspaceText} from '../../lib/workspace-text.js';
import './record-status.css';

const states={
 draft:[FileText,'Draft to review'],
 device:[HardDrive,'Saved on this device'],
 workspace:[BadgeCheck,'Saved to workspace'],
};

export function RecordStatus({state='draft',language}){
 const t=workspaceText(language);
 const [Icon,label]=states[state];
 return <span className="record-status" data-record-status={state}><Icon size={15} aria-hidden="true"/>{t(label)}</span>;
}

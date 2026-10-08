import {notFound} from 'next/navigation';
import AuditDebug from '@/components/audit-debug';
export default function AuditPage(){if(process.env.NODE_ENV!=='development')notFound();return <AuditDebug/>;}

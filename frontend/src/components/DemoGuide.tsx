import { Building2, Info, Route, ShieldCheck } from 'lucide-react';
import { Button, Modal } from './ui';
import { brand } from '../lib/brand';

export default function DemoGuide({ onClose }: { onClose: () => void }) {
  return (
    <Modal title={`How to explore ${brand.name}`} description="Two roles, one connected workflow. Try the demo without affecting real customers." onClose={onClose}>
      <div className="modal-body demo-guide">
        <section><span className="demo-guide-icon admin"><ShieldCheck size={21} /></span><div><small>01 / SUPER ADMIN</small><h3>Manage the platform</h3><p>Open <strong>Subscribers</strong> to provision an owner, set their property subscriptions or reset a password. Review plan requests, invoices and plan prices.</p></div></section>
        <section><span className="demo-guide-icon owner"><Building2 size={21} /></span><div><small>02 / SUBSCRIBER / OWNER</small><h3>Run your PG business</h3><p>Use Ajay’s sample workspace: <strong>4 properties and 240 beds</strong>. Explore the property filter, rooms, tenants, rent and subscription screens.</p></div></section>
        <section><span className="demo-guide-icon workflow"><Route size={21} /></span><div><small>03 / FOLLOW A WORKFLOW</small><h3>From enquiry to checkout</h3><p>Start at <strong>Enquiries</strong>, schedule a follow-up, reserve a bed in <strong>Bookings</strong>, check in, record a payment and then check out.</p></div></section>
        <p className="demo-guide-note"><Info size={17} /><span>Offline demo changes stay in this browser. No real payments or external messages are sent.</span></p>
      </div>
      <div className="modal-footer"><Button onClick={onClose}>Got it</Button></div>
    </Modal>
  );
}

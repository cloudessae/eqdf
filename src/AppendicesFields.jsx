import { Field, FileField, Section } from './ui';
import { APPENDIX_LIMITS } from './appendices';
import { prepareAttachment } from './attachments';

// Entries for the tables of the Appendices document. Signatures and signing dates stay blank there.
export default function AppendicesFields({ form, onChange, machineTab, attachments, onAttach }) {
  const field = (label, name, props) => <Field key={name} label={label} name={name} value={form[name]} onChange={onChange} maxLength={APPENDIX_LIMITS[name]} {...props} />;

  const attachment = (slot, label = 'Attachment') => (
    <FileField key={slot} label={label} name={`${slot}Attachment`} file={attachments[slot]} accept=".pdf,image/*"
      onChoose={async (file) => {
        const others = Object.entries(attachments).filter(([other]) => other !== slot).map(([, chosen]) => chosen);
        onAttach(slot, await prepareAttachment(file, others));
      }}
      onRemove={() => onAttach(slot, null)} />
  );

  // Shows the filled rows and one empty row after them
  const rows = (count, slot, fields) => {
    const isFilled = (n) => fields.some(([, name]) => form[name.replace('#', n)].trim()) || !!attachments[slot + n];
    const numbers = Array.from({ length: count }, (_, i) => i + 1);
    const last = numbers.filter(isFilled).at(-1) || 0;
    return (
      <div className="space-y-4">
        {numbers.slice(0, last + 1).map((n) => (
          <div key={n} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {fields.map(([label, name, props]) => field(`${n}. ${label}`, name.replace('#', n), props))}
            {attachment(slot + n, `${n}. Attachment`)}
          </div>
        ))}
        {last < count && <p className="text-sm text-muted">Up to {count} rows. The next one appears as you fill this in.</p>}
      </div>
    );
  };
  const grid = (...fields) => <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{fields}</div>;

  return (
    <>
      <Section title="Appendices" note="Printed in the Appendices document. Anything left empty stays as a blank line to fill in by hand, and so do all signatures. Attached files are added behind the document: PDF, JPG or PNG, up to 5 MB each and 10 MB together.">
        {grid(field('Recorded By', 'recordedBy', { placeholder: 'Name printed beside each entry below' }))}
      </Section>
      <Section title="4. Material of Construction Certificates">
        {rows(5, 'material', [['Certificate attached for', 'material#For'], ['Certificate number and date', 'material#Certificate']])}
      </Section>
      <Section title="5. Declaration of Conformance">
        {rows(5, 'conformity', [['Model', 'conformity#Model', { placeholder: 'From the FG Code' }], ['Document reference', 'conformity#Reference']])}
      </Section>
      <Section title="7. 21 CFR 11 Declaration of Conformance" note="Signs for Essae-Teraoka Pvt. Ltd.">
        {grid(field('Name', 'cfrName'), field('Designation', 'cfrDesignation'))}
      </Section>
      <Section title="8. Factory Calibration Test Report" note="The model comes from the FG Code.">
        {grid(field('Report number and date of issue', 'reportReference'), attachment('report'))}
      </Section>
      <Section title="9. Reference Weight Certificates">
        {rows(3, 'weight', [['Class of weights', 'weight#Class'], ['Certificate and date of issue', 'weight#Certificate']])}
      </Section>
      <Section title="10. Legal Metrology Model Approval" note="The model comes from the FG Code.">
        {grid(
          field('Report and date of issue', 'approvalReference'),
          field('Type of equipment', 'approvalEquipment', { placeholder: form.equipmentType || `From the ${machineTab} tab` }),
          attachment('approval')
        )}
      </Section>
      <Section title="11. Firmware Update" note={`The firmware version comes from the ${machineTab} tab, and the model from the FG Code.`}>
        {grid(field('Documentation reference', 'firmwareReference'), attachment('firmware'))}
      </Section>
      <Section title="12. ISO Certificate">
        {grid(
          field('Type of certification', 'isoType'), field('Scope of certificate', 'isoScope'),
          field('Date of issue', 'isoIssued', { type: 'date', maxLength: undefined }), field('Date of expiration', 'isoExpires', { type: 'date', maxLength: undefined }),
          attachment('iso')
        )}
      </Section>
    </>
  );
}

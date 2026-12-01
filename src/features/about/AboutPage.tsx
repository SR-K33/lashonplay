import { PageHeader } from '@/components/ui';
import { Signature } from '@/components/Signature';

export function AboutPage() {
  return (
    <div>
      <PageHeader title="אודות" />
      <div className="card space-y-3 p-5 text-[0.95rem]">
        <p>
          <bdi dir="ltr" className="font-display font-semibold">LashonPlay</bdi> — משחק תרגול להכנה למבחן הפטור בהבעה לדוברי עברית כשפה ראשונה
          באוניברסיטת בר־אילן. נבנה לקבוצת חברים מהלימודים.
        </p>
        <p>ההסברים והשאלות כתובים במילים שלנו. ליד כל פריט מצוינים המקור שלו וסטטוס האימות.</p>
        <p className="text-muted">אתר לא רשמי, ללא קשר לאוניברסיטת בר־אילן או לצוות המבחן.</p>
      </div>
      <Signature className="mt-12" />
    </div>
  );
}

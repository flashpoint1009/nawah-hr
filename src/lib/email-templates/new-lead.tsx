import { main, container, h1, text, link, button, footer } from './auth-styles'
import * as React from 'react'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components'

import type { TemplateEntry } from './registry'

interface NewLeadEmailProps {
  company_name?: string
  contact_name?: string
  job_title?: string | null
  phone?: string
  employee_count?: number | null
  city?: string | null
  challenge?: string | null
  source_label?: string | null
}

const row = {
  padding: '10px 0',
  borderBottom: '1px solid #e6ecef',
  fontSize: '15px',
  color: '#15384a',
} as const

const label = { color: '#6b7f8a', fontSize: '13px', display: 'block' } as const

const NewLeadEmail = ({
  company_name,
  contact_name,
  job_title,
  phone,
  employee_count,
  city,
  challenge,
  source_label,
}: NewLeadEmailProps) => (
  <Html lang="ar" dir="rtl">
    <Head />
    <Preview>طلب جديد: {company_name || contact_name || 'زائر'}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={{ ...text, color: '#167f79', fontWeight: 'bold' }}>نواة | إدارة المنصة</Text>
        <Heading style={h1}>طلب جديد: {company_name || contact_name || 'زائر'}</Heading>
        <Text style={text}>
          ملأ زائر فورم نواة وطلب عرضًا. بيانات التواصل هنا، والطلب مسجّل في منصة
          master تحت «طلبات الديمو».
        </Text>
        <Section style={{ marginTop: '24px' }}>
          <Text style={row}>
            <span style={label}>اسم الشركة</span>
            {company_name || 'لم يحدد بعد'}
          </Text>
          <Text style={row}>
            <span style={label}>اسم مقدّم الطلب</span>
            {contact_name ?? '—'}
            {job_title ? ` · ${job_title}` : ''}
          </Text>
          <Text style={row}>
            <span style={label}>رقم الموبايل</span>
            <span dir="ltr">{phone ?? '—'}</span>
          </Text>
          <Text style={row}>
            <span style={label}>عدد الموظفين</span>
            {employee_count ?? 'لم يحدد بعد'}
          </Text>
          {city ? (
            <Text style={row}>
              <span style={label}>المدينة</span>
              {city}
            </Text>
          ) : null}
          {challenge ? (
            <Text style={row}>
              <span style={label}>التحدي المطلوب</span>
              {challenge}
            </Text>
          ) : null}
          <Text style={row}>
            <span style={label}>من أين جاء</span>
            {source_label ?? 'الموقع'}
          </Text>
        </Section>
        <Button style={button} href={`tel:${phone ?? ''}`}>
          اتصل بالعميل الآن
        </Button>
        <Text style={footer}>
          هذا إشعار داخلي لإدارة منصة نواة. الطلبات تظهر أيضًا في
          {' '}
          <Link href="https://nawah.storhup.com/companies" style={link}>
            منصة master
          </Link>
          .
        </Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: NewLeadEmail,
  subject: (data: Record<string, any>) => `طلب جديد في نواة: ${data["company_name"] || data["contact_name"] || 'زائر'}`,
  displayName: 'إشعار مالك المنصة بطلب جديد',
  to: 'fpoint1009@gmail.com',
  previewData: {
    company_name: 'شركة النيل',
    contact_name: 'أحمد محمد',
    job_title: 'مدير الموارد البشرية',
    phone: '01012345678',
    employee_count: 30,
    city: 'القاهرة',
    challenge: 'حساب الرواتب',
    source_label: 'إعلان',
  },
} satisfies TemplateEntry

export default NewLeadEmail

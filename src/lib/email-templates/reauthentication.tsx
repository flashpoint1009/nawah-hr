import { main, container, h1, text, link, button, footer, codeStyle } from './auth-styles'
import * as React from 'react'

import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from '@react-email/components'

interface ReauthenticationEmailProps {
  token: string
}

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <Html lang="ar" dir="rtl">
    <Head />
    <Preview>رمز التحقق من نواة</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={{ ...text, color: "#167f79", fontWeight: "bold" }}>نواة | الموارد البشرية والرواتب</Text>
        <Heading style={h1}>تأكيد هويتك</Heading>
        <Text style={text}>استخدم الرمز التالي لتأكيد هويتك:</Text>
        <Text style={codeStyle}>{token}</Text>
        <Text style={footer}>
          هذا الرمز صالح لفترة محدودة. إذا لم تطلبه، تجاهل الرسالة ولا تشاركه مع أحد.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default ReauthenticationEmail


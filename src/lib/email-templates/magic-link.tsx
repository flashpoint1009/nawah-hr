import { main, container, h1, text, link, button, footer, codeStyle } from './auth-styles'
import * as React from 'react'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from '@react-email/components'

interface MagicLinkEmailProps {
  siteName: string
  confirmationUrl: string
}

export const MagicLinkEmail = ({
  siteName,
  confirmationUrl,
}: MagicLinkEmailProps) => (
  <Html lang="ar" dir="rtl">
    <Head />
    <Preview>رابط دخولك إلى {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={{ ...text, color: "#167f79", fontWeight: "bold" }}>نواة | الموارد البشرية والرواتب</Text>
        <Heading style={h1}>تسجيل الدخول</Heading>
        <Text style={text}>
          اضغط على الزر التالي للدخول إلى {siteName}. هذا الرابط صالح لفترة محدودة.
        </Text>
        <Button className="dm-btn" style={button} href={confirmationUrl}>
          تسجيل الدخول
        </Button>
        <Text style={footer}>
          إذا لم تطلب رابط الدخول، يمكنك تجاهل هذه الرسالة.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default MagicLinkEmail


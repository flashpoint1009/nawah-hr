import { main, container, h1, text, link, button, footer, codeStyle } from './auth-styles'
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
  Text,
} from '@react-email/components'

interface InviteEmailProps {
  siteName: string
  siteUrl: string
  confirmationUrl: string
}

export const InviteEmail = ({
  siteName,
  siteUrl,
  confirmationUrl,
}: InviteEmailProps) => (
  <Html lang="ar" dir="rtl">
    <Head />
    <Preview>دعوة للانضمام إلى {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={{ ...text, color: "#167f79", fontWeight: "bold" }}>نواة | الموارد البشرية والرواتب</Text>
        <Heading style={h1}>دعوتك إلى نواة</Heading>
        <Text style={text}>
          تمت دعوتك للانضمام إلى{' '}
          <Link href={siteUrl} style={link}>
            <strong>{siteName}</strong>
          </Link>
          ؛ اضغط على الزر التالي لقبول الدعوة وإعداد حسابك.
        </Text>
        <Button className="dm-btn" style={button} href={confirmationUrl}>
          قبول الدعوة
        </Button>
        <Text style={footer}>
          إذا لم تكن تتوقع هذه الدعوة، يمكنك تجاهل الرسالة.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default InviteEmail


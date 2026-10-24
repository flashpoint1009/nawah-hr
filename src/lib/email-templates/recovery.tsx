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

interface RecoveryEmailProps {
  siteName: string
  confirmationUrl: string
}

export const RecoveryEmail = ({
  siteName,
  confirmationUrl,
}: RecoveryEmailProps) => (
  <Html lang="ar" dir="rtl">
    <Head />
    <Preview>استعادة كلمة المرور في {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={{ ...text, color: "#167f79", fontWeight: "bold" }}>نواة | الموارد البشرية والرواتب</Text>
        <Heading style={h1}>استعادة كلمة المرور</Heading>
        <Text style={text}>
          تلقّينا طلبًا لاستعادة كلمة المرور لحسابك في {siteName}. اضغط على الزر التالي لاختيار كلمة مرور جديدة.
        </Text>
        <Button className="dm-btn" style={button} href={confirmationUrl}>
          تغيير كلمة المرور
        </Button>
        <Text style={footer}>
          إذا لم تطلب استعادة كلمة المرور، تجاهل هذه الرسالة؛ لن تتغير كلمة مرورك.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default RecoveryEmail


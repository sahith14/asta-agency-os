'use client'

import { Button } from '@/components/ui/button'
import {
  buildMailtoUrl,
  buildMessageTemplate,
  buildWhatsAppUrl,
  type MessageContext,
  type MessageTemplateType,
} from '@/lib/message-templates'
import { Mail, MessageCircle } from 'lucide-react'

/**
 * One-click WhatsApp (`wa.me`) and Email (`mailto:`) draft buttons.
 * Opens prefilled drafts only — never auto-sends or claims delivery.
 */
export function MessageDispatchButtons({
  type,
  phone,
  email,
  context,
  size = 'sm',
  className = '',
}: {
  type: MessageTemplateType
  phone?: string | null
  email?: string | null
  context: MessageContext
  size?: 'sm' | 'default'
  className?: string
}) {
  const { subject, body } = buildMessageTemplate(type, context)
  const waUrl = buildWhatsAppUrl(phone, body)
  const mailUrl = buildMailtoUrl(email, subject, body)

  if (!waUrl && !mailUrl) return null

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {waUrl && (
        <Button asChild variant="outline" size={size} title="Opens a prefilled WhatsApp draft — review before sending">
          <a href={waUrl} target="_blank" rel="noopener noreferrer">
            <MessageCircle className="h-3.5 w-3.5 mr-1" />
            WhatsApp draft
          </a>
        </Button>
      )}
      {mailUrl && (
        <Button asChild variant="outline" size={size} title="Opens a prefilled email draft — review before sending">
          <a href={mailUrl}>
            <Mail className="h-3.5 w-3.5 mr-1" />
            Email draft
          </a>
        </Button>
      )}
    </div>
  )
}

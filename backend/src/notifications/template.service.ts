import { Injectable } from '@nestjs/common';

export interface TemplateContext {
  [key: string]: string | number | undefined;
}

const layout = (title: string, body: string) => `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>${title}</title></head>
<body style="font-family: system-ui, sans-serif; background: #f5f5f7; padding: 24px; color: #1c1c1e;">
  <div style="max-width: 560px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 32px; box-shadow: 0 2px 6px rgba(0,0,0,0.06);">
    <h1 style="color: #1e3a8a; margin-top: 0;">GCT — Gestion de Tontine</h1>
    ${body}
    <hr style="border: none; border-top: 1px solid #eee; margin: 32px 0;">
    <p style="font-size: 12px; color: #8e8e93;">Ce message a été envoyé automatiquement par l'application GCT. Merci de ne pas répondre directement.</p>
  </div>
</body></html>`;

const templates: Record<string, (ctx: TemplateContext) => { subject: string; html: string }> = {
  invitation: (ctx) => ({
    subject: `Invitation à rejoindre "${ctx.groupName}"`,
    html: layout(
      'Invitation',
      `<p>Bonjour,</p>
       <p><strong>${ctx.inviterName}</strong> vous invite à rejoindre le groupe de tontine <strong>${ctx.groupName}</strong>.</p>
       <p>Cliquez sur le bouton ci-dessous pour accepter l'invitation (valable ${ctx.expiresInDays} jours) :</p>
       <p style="text-align: center; margin: 24px 0;">
         <a href="${ctx.acceptUrl}" style="background: #1e3a8a; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; display: inline-block;">Accepter l'invitation</a>
       </p>
       <p>Si le bouton ne fonctionne pas, copiez-collez ce lien : <br><code>${ctx.acceptUrl}</code></p>`,
    ),
  }),
  contributionReminder: (ctx) => ({
    subject: `Rappel de cotisation — ${ctx.groupName}`,
    html: layout(
      'Rappel cotisation',
      `<p>Bonjour ${ctx.firstName},</p>
       <p>Votre cotisation de <strong>${ctx.amount} ${ctx.currency}</strong> pour le cycle ${ctx.cycleNumber} du groupe <strong>${ctx.groupName}</strong> est due le <strong>${ctx.dueDate}</strong>.</p>
       <p>${ctx.urgency}</p>
       <p>Connectez-vous à GCT pour régulariser votre paiement.</p>`,
    ),
  }),
  contributionValidated: (ctx) => ({
    subject: `Cotisation validée — ${ctx.groupName}`,
    html: layout(
      'Cotisation validée',
      `<p>Bonjour ${ctx.firstName},</p>
       <p>Votre cotisation de <strong>${ctx.amount} ${ctx.currency}</strong> pour le cycle ${ctx.cycleNumber} du groupe <strong>${ctx.groupName}</strong> a été enregistrée.</p>
       <p>Merci de votre participation.</p>`,
    ),
  }),
  penaltyApplied: (ctx) => ({
    subject: `Pénalité appliquée — ${ctx.groupName}`,
    html: layout(
      'Pénalité',
      `<p>Bonjour ${ctx.firstName},</p>
       <p>Une pénalité de <strong>${ctx.penalty} ${ctx.currency}</strong> a été appliquée sur votre cotisation du cycle ${ctx.cycleNumber} du groupe <strong>${ctx.groupName}</strong> pour cause de retard.</p>`,
    ),
  }),
  distributionPaid: (ctx) => ({
    subject: `Distribution effectuée — ${ctx.groupName}`,
    html: layout(
      'Distribution',
      `<p>Bonjour,</p>
       <p>Le cycle ${ctx.cycleNumber} du groupe <strong>${ctx.groupName}</strong> a été distribué.</p>
       <p>Bénéficiaire : <strong>${ctx.beneficiaryName}</strong> — Montant : <strong>${ctx.amount} ${ctx.currency}</strong>.</p>`,
    ),
  }),
  memberJoined: (ctx) => ({
    subject: `Nouveau membre dans ${ctx.groupName}`,
    html: layout(
      'Nouveau membre',
      `<p>Bonjour,</p>
       <p><strong>${ctx.memberName}</strong> vient de rejoindre le groupe <strong>${ctx.groupName}</strong>.</p>`,
    ),
  }),
  // Les trois modèles ci-dessous contiennent du texte saisi par les membres (référence,
  // motif, nom de pénalité) : tout est échappé avant insertion dans le HTML.
  paymentDeclared: (ctx) => ({
    subject: `Paiement signalé par ${ctx.memberName} — ${ctx.groupName}`,
    html: layout(
      'Paiement signalé',
      `<p>Bonjour ${esc(ctx.firstName)},</p>
       <p><strong>${esc(ctx.memberName)}</strong> signale avoir payé <strong>${esc(ctx.amount)} ${esc(ctx.currency)}</strong>
          pour la ${esc(ctx.label)} dans le groupe <strong>${esc(ctx.groupName)}</strong>.</p>
       <ul>
         <li>Mode : ${esc(ctx.mode)}</li>
         <li>Date du paiement : ${esc(ctx.paidAt)}</li>
         ${ctx.reference ? `<li>Référence : ${esc(ctx.reference)}</li>` : ''}
       </ul>
       <p>Merci de vérifier la réception puis de <strong>confirmer ou rejeter</strong> ce paiement depuis le tableau de bord du groupe.</p>`,
    ),
  }),
  paymentDeclarationConfirmed: (ctx) => ({
    subject: `Paiement confirmé — ${ctx.groupName}`,
    html: layout(
      'Paiement confirmé',
      `<p>Bonjour ${esc(ctx.firstName)},</p>
       <p>Votre paiement de <strong>${esc(ctx.amount)} ${esc(ctx.currency)}</strong> pour la ${esc(ctx.label)}
          dans le groupe <strong>${esc(ctx.groupName)}</strong> a été confirmé et enregistré.</p>`,
    ),
  }),
  paymentDeclarationRejected: (ctx) => ({
    subject: `Paiement non confirmé — ${ctx.groupName}`,
    html: layout(
      'Paiement non confirmé',
      `<p>Bonjour ${esc(ctx.firstName)},</p>
       <p>Votre paiement signalé de <strong>${esc(ctx.amount)} ${esc(ctx.currency)}</strong> pour la ${esc(ctx.label)}
          dans le groupe <strong>${esc(ctx.groupName)}</strong> n'a pas été confirmé.</p>
       <p>Motif : <em>${esc(ctx.reason)}</em></p>
       <p>Contactez le trésorier ou l'organisateur, puis signalez à nouveau le paiement si nécessaire.</p>`,
    ),
  }),
};

function esc(value: string | number | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Injectable()
export class TemplateService {
  render(
    templateName: keyof typeof templates,
    context: TemplateContext,
  ): { subject: string; html: string } {
    const fn = templates[templateName];
    if (!fn) throw new Error(`Template inconnu: ${templateName}`);
    return fn(context);
  }
}

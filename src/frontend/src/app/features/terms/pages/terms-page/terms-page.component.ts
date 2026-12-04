import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocaleService } from '../../../../core/i18n/locale.service';

interface TermsCopy {
  title: string;
  reviewNotice: string;
  introduction: string;
  sections: readonly { id: string; title: string; body: string }[];
  privacyLink: string;
}

const terms = {
  en: {
    title: 'Terms of Service',
    reviewNotice: 'Draft for review. These terms are not in effect.',
    introduction: 'Parenthesis helps parents and caregivers coordinate schedules, decisions and family memories.',
    sections: [
      { id: 'accounts', title: 'Accounts and access',
        body: 'Parent accounts are for adults who are authorized to act for their family. Use your own credentials and keep your password and device PIN private. Invite only people who are authorized to see the family information you intend to share.' },
      { id: 'sharing', title: 'Family content and sharing',
        body: 'You keep the rights you have in the content you provide. Use Parenthesis only to store and share content you have permission to provide. Parenthesis needs permission to store, process and display that content to deliver the features and sharing choices you use. Check who can see an item before sharing it.' },
      { id: 'conduct', title: 'Acceptable use',
        body: 'Use the service lawfully. Do not use it to harass, threaten, impersonate or monitor someone without authorization. Do not access other accounts or family spaces without permission, bypass access controls, or upload malicious or unlawful content.' },
      { id: 'coordination', title: 'Schedules, decisions and emergencies',
        body: 'Parenthesis is a coordination tool. It does not provide legal or medical advice, interpret or modify custody orders, or provide emergency response. Follow applicable orders and agreements, confirm important arrangements directly, and use local emergency services when immediate help is needed.' },
      { id: 'connections', title: 'Connected services',
        body: 'If you connect a third-party service, its own terms and privacy practices apply to information you send there. Review what will be shared before connecting. Disconnecting a service does not necessarily remove copies already exported to it.' },
      { id: 'closure', title: 'Account closure and access restrictions',
        body: 'You can request account closure through Parenthesis. Access may be restricted when needed to address misuse, protect someone’s safety, or comply with law. The Privacy Notice explains what happens to personal information and shared records when an account is deleted.' },
      { id: 'changes', title: 'Changes to these terms',
        body: 'The final page will identify the operator and the effective date. Parenthesis will explain how it provides notice of material changes and when it asks you to agree again.' },
    ],
    privacyLink: 'Read the Privacy Notice',
  },
  'es-419': {
    title: 'Términos del servicio',
    reviewNotice: 'Borrador para revisión. Estos términos aún no están vigentes.',
    introduction: 'Parenthesis ayuda a madres, padres y cuidadores a coordinar horarios, decisiones y recuerdos familiares.',
    sections: [
      { id: 'accounts', title: 'Cuentas y acceso',
        body: 'Las cuentas de madres y padres son para personas adultas autorizadas a actuar por su familia. Usa tus propias credenciales y mantén en privado tu contraseña y el PIN de tu dispositivo. Invita solo a quienes tengan autorización para ver la información familiar que quieres compartir.' },
      { id: 'sharing', title: 'Contenido familiar y uso compartido',
        body: 'Conservas los derechos que tengas sobre el contenido que aportas. Usa Parenthesis solo para guardar y compartir contenido que tengas permiso de aportar. Parenthesis necesita permiso para guardar, procesar y mostrar ese contenido para ofrecer las funciones y las opciones de uso compartido que eliges. Revisa quién puede ver cada elemento antes de compartirlo.' },
      { id: 'conduct', title: 'Uso aceptable',
        body: 'Usa el servicio de forma lícita. No lo uses para acosar, amenazar, suplantar la identidad de otra persona ni vigilarla sin autorización. No accedas sin permiso a otras cuentas o espacios familiares, eludas los controles de acceso ni subas contenido malicioso o ilícito.' },
      { id: 'coordination', title: 'Horarios, decisiones y emergencias',
        body: 'Parenthesis es una herramienta de coordinación. No proporciona asesoría legal ni médica, no interpreta ni modifica órdenes de custodia y no responde a emergencias. Cumple las órdenes y los acuerdos aplicables, confirma directamente los arreglos importantes y recurre a los servicios de emergencia locales si necesitas ayuda inmediata.' },
      { id: 'connections', title: 'Servicios conectados',
        body: 'Si conectas un servicio externo, sus propios términos y prácticas de privacidad se aplican a la información que le envíes. Revisa qué se compartirá antes de conectarlo. Desconectar un servicio no elimina necesariamente las copias que ya se exportaron.' },
      { id: 'closure', title: 'Cierre de cuenta y restricciones de acceso',
        body: 'Puedes solicitar el cierre de tu cuenta a través de Parenthesis. Se puede restringir el acceso para atender usos indebidos, proteger la seguridad de una persona o cumplir la ley. El Aviso de privacidad explica qué sucede con la información personal y los registros compartidos cuando se elimina una cuenta.' },
      { id: 'changes', title: 'Cambios a estos términos',
        body: 'La página definitiva identificará al operador del servicio y la fecha de entrada en vigor. Parenthesis explicará cómo avisará de los cambios importantes y cuándo pedirá que vuelvas a aceptar los términos.' },
    ],
    privacyLink: 'Leer el Aviso de privacidad',
  },
} satisfies Record<'en' | 'es-419', TermsCopy>;

@Component({
  selector: 'app-terms-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <article aria-labelledby="terms-title">
      <h1 id="terms-title">{{ copy().title }}</h1>
      <p class="review-notice text-body-medium">{{ copy().reviewNotice }}</p>
      <p>{{ copy().introduction }}</p>
      @for (section of copy().sections; track section.id) {
        <section [attr.aria-labelledby]="section.id">
          <h2 [id]="section.id">{{ section.title }}</h2>
          <p>{{ section.body }}</p>
        </section>
      }
      <p><a class="text-body-strong" routerLink="/privacy">{{ copy().privacyLink }}</a></p>
    </article>
  `,
  styles: `
    article, section { display: grid; min-inline-size: 0; }
    article { gap: var(--space-6); }
    section { gap: var(--space-2); }
    h1, h2, p { margin: 0; }
    .review-notice { color: var(--color-text-secondary); }
    a { display: inline-flex; min-block-size: var(--target-min); align-items: center; }
  `,
})
export class TermsPage {
  private readonly locale = inject(LocaleService);
  protected readonly copy = computed<TermsCopy>(() => terms[this.locale.locale()]);
}

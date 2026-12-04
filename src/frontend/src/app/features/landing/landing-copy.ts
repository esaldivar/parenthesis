import { AppLocale } from '../../core/i18n/locale.service';

/** English, then Spanish (es-419). Kept with the public page so its copy stays out of the startup bundle. */
export type Bilingual = readonly [english: string, spanish: string];

export function pick(text: Bilingual, locale: AppLocale): string {
  return locale === 'es-419' ? text[1] : text[0];
}

/** Copy from the approved Figma frames (17 · Account · Login & Sign Up › Public landing page, #804). */
export const LANDING_COPY = {
  skip: ['Skip to main content', 'Ir al contenido principal'],
  language: ['Language', 'Idioma'],
  signIn: ['Sign in', 'Iniciar sesión'],
  createAccount: ['Create account', 'Crear una cuenta'],
  accountNav: ['Account', 'Cuenta'],
  heading: ['Co-parenting, organized together.', 'La crianza compartida, organizada en equipo.'],
  intro: [
    'Parenthesis gives both parents a shared calendar, one place for the kids’ essentials, and a calm way to agree on changes.',
    'Parenthesis les da a madres y padres un calendario compartido, un lugar para la información de sus hijos y una forma tranquila de acordar cambios.',
  ],
  metaDescription: [
    'Parenthesis helps co-parents share one family calendar, agree on changes, keep the kids’ essentials and shared expense records in one place, and share photos from family events.',
    'Parenthesis ayuda a madres y padres que crían por separado a compartir un calendario familiar, acordar cambios, guardar la información de sus hijos y los registros de gastos compartidos, y compartir fotos de eventos familiares.',
  ],
  helpsHeading: ['How Parenthesis helps your family', 'Así ayuda Parenthesis a tu familia'],
  helpsContext: [
    'Product design previews with sample family details.',
    'Vistas del producto con datos de ejemplo.',
  ],
  googleDataUse: [
    'If you continue with Google, we use your Google account ID, email and name to set up your Parenthesis account and sign you in. If you connect Google Calendar separately, we copy confirmed family events from the event categories you choose. If you connect Google Photos separately, we export the Family Memories photos you choose.',
    'Si continúas con Google, usamos el identificador, el correo electrónico y el nombre de tu cuenta de Google para configurar tu cuenta de Parenthesis e iniciar sesión. Si conectas Google Calendar por separado, copiamos los eventos familiares confirmados de las categorías que elijas. Si conectas Google Fotos por separado, exportamos las fotos de Recuerdos familiares que elijas.',
  ],
  privacy: ['Privacy Notice', 'Aviso de privacidad'],
  terms: ['Terms of Service', 'Términos del servicio'],
  help: ['Help & Support', 'Ayuda y soporte'],
  footerNav: ['Legal', 'Información legal'],
} as const satisfies Record<string, Bilingual>;

export const VIDEO_COPY = {
  caption: [
    'How Parenthesis works · Silent explainer',
    'Cómo funciona Parenthesis · Video sin sonido',
  ],
  label: [
    'How Parenthesis works, a silent explainer video',
    'Cómo funciona Parenthesis, un video sin sonido',
  ],
  watch: ['Watch explainer', 'Ver el video'],
  play: ['Play', 'Reproducir'],
  pause: ['Pause', 'Pausar'],
  playLabel: ['Play the explainer video', 'Reproducir el video'],
  pauseLabel: ['Pause the explainer video', 'Pausar el video'],
  failed: [
    'The video couldn’t load. Its content is described below.',
    'No se pudo cargar el video. Su contenido se describe a continuación.',
  ],
  transcriptToggle: ['What the video shows', 'Qué muestra el video'],
} as const satisfies Record<string, Bilingual>;

interface Scene {
  readonly heading: Bilingual;
  readonly text: Bilingual;
  readonly shows: Bilingual;
}

/**
 * A text alternative for the silent explainer: every on-screen caption, in order (keys keep their written order), and
 * what each scene shows. Keep in step with the video file (public/video/parenthesis-explainer-v1-720p.mp4).
 */
export const VIDEO_SCENES = {
  homes: {
    heading: ['Two homes. One family.', 'Dos casas. Una familia.'],
    text: [
      'Parenthesis keeps hand-offs, plans and the little things in one shared place.',
      'Parenthesis reúne los cambios de casa, los planes y los pequeños detalles en un lugar compartido.',
    ],
    shows: [
      'An illustrated street with two houses. A parent drives up with their child.',
      'Una calle ilustrada con dos casas. Un padre llega en auto con su hijo.',
    ],
  },
  handoffs: {
    heading: ['Hand-offs, without the back-and-forth.', 'Cambios de casa, sin idas y vueltas.'],
    text: [
      'Everyone knows who has the kids, and when.',
      'Todos saben con quién están los niños y cuándo.',
    ],
    shows: [
      'One parent waves goodbye as the child runs to hug the other parent.',
      'Un padre se despide con la mano mientras el niño corre a abrazar a su madre.',
    ],
  },
  calendar: {
    heading: ['One calendar for both homes.', 'Un calendario para las dos casas.'],
    text: [
      'Parenting time, school, activities and appointments, side by side.',
      'Tiempo con cada progenitor, escuela, actividades y citas, lado a lado.',
    ],
    shows: [
      'The Parenthesis calendar in week and month views, with each parent’s time and the children’s events.',
      'El calendario de Parenthesis en vista semanal y mensual, con el tiempo de cada progenitor y los eventos de los niños.',
    ],
  },
  approvals: {
    heading: [
      'Nothing changes until you both agree.',
      'Nada cambia hasta que ambos estén de acuerdo.',
    ],
    text: [
      'Jordan proposed the science fair. Alex approves, and it’s confirmed.',
      'Jordan propuso la feria de ciencias. Alex la aprueba y queda confirmada.',
    ],
    shows: [
      'A science fair event waiting for approval. Alex selects Approve, and the event is marked Confirmed.',
      'Un evento de feria de ciencias pendiente de aprobación. Alex selecciona Aprobar y el evento queda Confirmado.',
    ],
  },
  chat: {
    heading: ['Share an event right in the chat.', 'Comparte un evento directamente en el chat.'],
    text: [
      'Tap the card and the event opens, with its status, so nobody’s confused.',
      'Toca la tarjeta y el evento se abre con su estado, para que nadie se confunda.',
    ],
    shows: [
      'A message between the parents with the science fair card. Opening it shows the event and its pending status.',
      'Un mensaje entre los padres con la tarjeta de la feria de ciencias. Al abrirla se ven el evento y su estado pendiente.',
    ],
  },
  essentials: {
    heading: [
      'Everything the kids need, in one place.',
      'Todo lo que los niños necesitan, en un solo lugar.',
    ],
    text: [
      'School, medical, sizes, routines and emergency contacts, always up to date.',
      'Escuela, salud, tallas, rutinas y contactos de emergencia, siempre al día.',
    ],
    shows: [
      'Child Essentials for Kai: School, Allergies & Food, Routines, Clothing & Shoes, What Helps, Shared Caregivers, Emergency Contacts and Medical.',
      'La información esencial de Kai: Escuela, Alergias y comida, Rutinas, Ropa y calzado, Lo que ayuda, Cuidadores compartidos, Contactos de emergencia y Salud.',
    ],
  },
  devices: {
    heading: ['On the web and on your phone.', 'En la web y en tu teléfono.'],
    text: [
      'Real app screens. The family and events are made up.',
      'Pantallas reales de la app. La familia y los eventos son ficticios.',
    ],
    shows: [
      'The calendar and messages on three phone screens.',
      'El calendario y los mensajes en tres pantallas de teléfono.',
    ],
  },
  closing: {
    heading: ['Co-parenting, organized together.', 'La crianza compartida, organizada en equipo.'],
    text: ['parenthesisfamily.com', 'parenthesisfamily.com'],
    shows: [
      'Both parents swing their child between them, then the Parenthesis logo appears.',
      'Los dos padres columpian a su hijo entre ellos y luego aparece el logotipo de Parenthesis.',
    ],
  },
} as const satisfies Record<string, Scene>;

interface Preview {
  readonly heading: Bilingual;
  readonly example: Bilingual;
  readonly alt: Bilingual;
  readonly image: string;
  readonly width: number;
  readonly height: number;
}

/**
 * The four product previews, in page order, each paired with the everyday example it shows (approved Figma frames).
 * Keyed by preview id; the keys keep their written order.
 */
export const PREVIEWS = {
  calendar: {
    heading: [
      'Agree on changes before plans move',
      'Acuerden los cambios antes de cambiar los planes',
    ],
    example: [
      'A new pickup time stays pending until the other parent approves it. Both parents can see the confirmed plan.',
      'Un nuevo horario de recogida queda pendiente hasta que el otro progenitor lo apruebe. Ambos pueden consultar el plan confirmado.',
    ],
    alt: [
      'Sample Calendar week for Kai and Aurora. Parenting time with Sam and with Alex, a piano lesson and soccer practice are confirmed; a proposed dinner is shown separately as Proposed until the other parent answers.',
      'Semana de ejemplo en el Calendario de Kai y Aurora. El tiempo con Sam y con Alex, una clase de piano y una práctica de fútbol están confirmados; una cena propuesta aparece aparte como Propuesta hasta que el otro progenitor responda.',
    ],
    image: 'calendar',
    width: 850,
    height: 591,
  },
  essentials: {
    heading: [
      'Find the details that travel between homes',
      'Encuentren los datos que van de una casa a otra',
    ],
    example: [
      'Keep school contacts, allergies and routines together so either parent can find what they need.',
      'Guarden los contactos de la escuela, las alergias y las rutinas en un solo lugar.',
    ],
    alt: [
      'Sample Child Essentials for Kai: School, Allergies & Food, Routines, Clothing & Shoes, What Helps, Shared Caregivers, Emergency Contacts and Medical.',
      'Información esencial de ejemplo de Kai: Escuela, Alergias y comida, Rutinas, Ropa y calzado, Lo que ayuda, Cuidadores compartidos, Contactos de emergencia y Salud.',
    ],
    image: 'essentials',
    width: 850,
    height: 437,
  },
  records: {
    heading: [
      'Keep a shared record of family expenses',
      'Lleven un registro compartido de los gastos',
    ],
    example: [
      'See what was agreed, what was paid, and what still needs acknowledgment.',
      'Consulten qué acordaron, qué se pagó y qué sigue pendiente de confirmación.',
    ],
    alt: [
      'Sample Shared records: an agreed summer camp fund, a school laptop proposal awaiting agreement where nothing is owed yet, and two child support payments, one to confirm and one received.',
      'Registros compartidos de ejemplo: un fondo acordado para el campamento de verano, una propuesta de computadora escolar pendiente de acuerdo sin montos adeudados aún, y dos pagos de manutención, uno por confirmar y otro recibido.',
    ],
    image: 'records',
    width: 900,
    height: 661,
  },
  memories: {
    heading: ['Share photos from family events', 'Compartan fotos de momentos en familia'],
    example: [
      'Add photos to a calendar event so both parents can enjoy the moments they missed.',
      'Agreguen fotos a un evento del calendario para que ambos puedan ver los momentos que se perdieron.',
    ],
    alt: [
      'Sample Family Memories timeline with photo albums from a beach day, a kite festival, a chalk art afternoon and a park picnic.',
      'Línea de tiempo de ejemplo en Recuerdos familiares, con álbumes de fotos de un día de playa, un festival de cometas, una tarde de arte con tiza y un picnic en el parque.',
    ],
    image: 'memories',
    width: 900,
    height: 820,
  },
} as const satisfies Record<string, Preview>;

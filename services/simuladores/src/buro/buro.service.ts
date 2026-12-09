import crypto from 'node:crypto';
import { datosDe } from '../config/datosPerfiles';

export type ModoBuro = 'NORMAL' | 'LENTO' | 'CAIDO';

export const LIMITE_POR_SEGUNDO = 10;
export const PROBABILIDAD_LENTA_NORMAL = 0.3;
export const DEMORA_LENTA_MIN_MS = 8_000;
export const DEMORA_LENTA_MAX_MS = 15_000;
export const DEMORA_MODO_LENTO_MS = 15_000;

export const NS_BURO = 'urn:neolend:simulador:buro:v1';
const NS_SOAP = 'http://schemas.xmlsoap.org/soap/envelope/';

interface Estadisticas {
  recibidas: number;
  respondidas: number;
  lentas: number;
  rechazadasPorLimite: number;
  rechazadasPorCaida: number;
  invalidas: number;
  ultimaConsultaEn: string | null;
}

export interface ReporteMora {
  acuseId: string;
  recibidoEn: string;
  reporte: Record<string, unknown>;
}

class BuroSimulado {
  private modo: ModoBuro = 'NORMAL';
  private modoDesde = new Date().toISOString();
  private ventana: number[] = [];
  private stats: Estadisticas = this.statsVacias();
  private reportes: ReporteMora[] = [];

  private statsVacias(): Estadisticas {
    return {
      recibidas: 0,
      respondidas: 0,
      lentas: 0,
      rechazadasPorLimite: 0,
      rechazadasPorCaida: 0,
      invalidas: 0,
      ultimaConsultaEn: null,
    };
  }

  estado() {
    const ahora = Date.now();
    return {
      modo: this.modo,
      modoDesde: this.modoDesde,
      limitePorSegundo: LIMITE_POR_SEGUNDO,
      consultasUltimoSegundo: this.ventana.filter((t) => ahora - t < 1000).length,
      comportamiento: {
        NORMAL: `el ${PROBABILIDAD_LENTA_NORMAL * 100} % tarda entre ${DEMORA_LENTA_MIN_MS / 1000} y ${DEMORA_LENTA_MAX_MS / 1000} s`,
        LENTO: `todas tardan ${DEMORA_MODO_LENTO_MS / 1000} s`,
        CAIDO: 'todas devuelven 503',
      },
      estadisticas: this.stats,
    };
  }

  cambiarModo(modo: ModoBuro) {
    if (modo !== this.modo) {
      this.modo = modo;
      this.modoDesde = new Date().toISOString();
    }
    return this.estado();
  }

  reiniciarEstadisticas() {
    this.stats = this.statsVacias();
  }

  /** Limitador de ventana deslizante de 1 s, global para todos los clientes. */
  private admitir(): boolean {
    const ahora = Date.now();
    this.ventana = this.ventana.filter((t) => ahora - t < 1000);
    if (this.ventana.length >= LIMITE_POR_SEGUNDO) return false;
    this.ventana.push(ahora);
    return true;
  }

  /**
   * Decide qué pasa con una consulta. Devuelve la demora a aplicar o el rechazo.
   * Orden: caído → límite → latencia según modo.
   */
  evaluarEntrada(): { tipo: 'CAIDO' } | { tipo: 'LIMITE' } | { tipo: 'OK'; demoraMs: number } {
    this.stats.recibidas++;
    this.stats.ultimaConsultaEn = new Date().toISOString();
    if (this.modo === 'CAIDO') {
      this.stats.rechazadasPorCaida++;
      return { tipo: 'CAIDO' };
    }
    if (!this.admitir()) {
      this.stats.rechazadasPorLimite++;
      return { tipo: 'LIMITE' };
    }
    let demoraMs = 50 + Math.floor(Math.random() * 250);
    if (this.modo === 'LENTO') {
      demoraMs = DEMORA_MODO_LENTO_MS;
    } else if (Math.random() < PROBABILIDAD_LENTA_NORMAL) {
      demoraMs = DEMORA_LENTA_MIN_MS + Math.floor(Math.random() * (DEMORA_LENTA_MAX_MS - DEMORA_LENTA_MIN_MS));
    }
    if (demoraMs >= DEMORA_LENTA_MIN_MS) this.stats.lentas++;
    return { tipo: 'OK', demoraMs };
  }

  marcarRespondida() {
    this.stats.respondidas++;
  }

  marcarInvalida() {
    this.stats.invalidas++;
  }

  consultar(documento: string) {
    return { consultaId: crypto.randomUUID(), documento, ...datosDe(documento).buro };
  }

  registrarReporteMora(reporte: Record<string, unknown>): ReporteMora {
    const acuse: ReporteMora = {
      acuseId: crypto.randomUUID(),
      recibidoEn: new Date().toISOString(),
      reporte,
    };
    this.reportes.unshift(acuse);
    this.reportes = this.reportes.slice(0, 100);
    return acuse;
  }

  reportesMora(): ReporteMora[] {
    return this.reportes;
  }
}

export const buro = new BuroSimulado();

// ==================== XML ====================

function escaparXml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Extrae el documento de un sobre SOAP con la operación ConsultarHistorial,
 * con o sin prefijo de namespace. Devuelve null si el XML no es la operación esperada.
 */
export function leerConsultaHistorial(xml: string): string | null {
  const operacion = xml.match(
    /<(?:[\w-]+:)?ConsultarHistorial\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?ConsultarHistorial\s*>/,
  );
  if (!operacion) return null;
  const doc = operacion[1].match(/<(?:[\w-]+:)?documento\b[^>]*>\s*([^<]+?)\s*<\/(?:[\w-]+:)?documento\s*>/);
  if (!doc) return null;
  const valor = doc[1].trim();
  return /^[0-9A-Za-z-]{4,20}$/.test(valor) ? valor : null;
}

export function xmlRespuestaHistorial(r: ReturnType<BuroSimulado['consultar']>): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="${NS_SOAP}" xmlns:bur="${NS_BURO}">
  <soapenv:Body>
    <bur:ConsultarHistorialResponse>
      <bur:consultaId>${r.consultaId}</bur:consultaId>
      <bur:documento>${escaparXml(r.documento)}</bur:documento>
      <bur:encontrado>${r.encontrado}</bur:encontrado>
      <bur:deudaVigente moneda="USD">${r.deudaVigente.toFixed(2)}</bur:deudaVigente>
      <bur:atrasos12m>${r.atrasos12m}</bur:atrasos12m>
      <bur:calificacion>${r.calificacion}</bur:calificacion>
      <bur:entidadesConDeuda>${r.entidadesConDeuda}</bur:entidadesConDeuda>
      <bur:fechaConsulta>${new Date().toISOString()}</bur:fechaConsulta>
    </bur:ConsultarHistorialResponse>
  </soapenv:Body>
</soapenv:Envelope>`;
}

export function xmlFault(
  faultcode: 'soapenv:Client' | 'soapenv:Server',
  mensaje: string,
  codigo: string,
  extra: Record<string, string | number> = {},
): string {
  const detalle = Object.entries(extra)
    .map(([k, v]) => `<bur:${k}>${escaparXml(String(v))}</bur:${k}>`)
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="${NS_SOAP}" xmlns:bur="${NS_BURO}">
  <soapenv:Body>
    <soapenv:Fault>
      <faultcode>${faultcode}</faultcode>
      <faultstring>${escaparXml(mensaje)}</faultstring>
      <detail><bur:codigo>${codigo}</bur:codigo>${detalle}</detail>
    </soapenv:Fault>
  </soapenv:Body>
</soapenv:Envelope>`;
}

export function wsdl(urlServicio: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<definitions name="BuroCrediticio" targetNamespace="${NS_BURO}"
  xmlns="http://schemas.xmlsoap.org/wsdl/" xmlns:soap="http://schemas.xmlsoap.org/wsdl/soap/"
  xmlns:tns="${NS_BURO}" xmlns:xsd="http://www.w3.org/2001/XMLSchema">
  <types>
    <xsd:schema targetNamespace="${NS_BURO}" elementFormDefault="qualified">
      <xsd:element name="ConsultarHistorial">
        <xsd:complexType><xsd:sequence><xsd:element name="documento" type="xsd:string"/></xsd:sequence></xsd:complexType>
      </xsd:element>
      <xsd:element name="ConsultarHistorialResponse">
        <xsd:complexType><xsd:sequence>
          <xsd:element name="consultaId" type="xsd:string"/>
          <xsd:element name="documento" type="xsd:string"/>
          <xsd:element name="encontrado" type="xsd:boolean"/>
          <xsd:element name="deudaVigente" type="xsd:decimal"/>
          <xsd:element name="atrasos12m" type="xsd:int"/>
          <xsd:element name="calificacion" type="xsd:string"/>
          <xsd:element name="entidadesConDeuda" type="xsd:int"/>
          <xsd:element name="fechaConsulta" type="xsd:dateTime"/>
        </xsd:sequence></xsd:complexType>
      </xsd:element>
    </xsd:schema>
  </types>
  <message name="ConsultarHistorialRequest"><part name="parameters" element="tns:ConsultarHistorial"/></message>
  <message name="ConsultarHistorialResponse"><part name="parameters" element="tns:ConsultarHistorialResponse"/></message>
  <portType name="BuroPortType">
    <operation name="ConsultarHistorial">
      <input message="tns:ConsultarHistorialRequest"/><output message="tns:ConsultarHistorialResponse"/>
    </operation>
  </portType>
  <binding name="BuroBinding" type="tns:BuroPortType">
    <soap:binding style="document" transport="http://schemas.xmlsoap.org/soap/http"/>
    <operation name="ConsultarHistorial">
      <soap:operation soapAction="${NS_BURO}#ConsultarHistorial"/>
      <input><soap:body use="literal"/></input><output><soap:body use="literal"/></output>
    </operation>
  </binding>
  <service name="BuroService">
    <port name="BuroPort" binding="tns:BuroBinding"><soap:address location="${escaparXml(urlServicio)}"/></port>
  </service>
</definitions>`;
}

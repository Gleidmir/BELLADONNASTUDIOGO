import { toast } from "sonner";
import { supabase, isSupabaseConfigured } from "./supabase";

export interface Service {
  id: string;
  name: string;
  price: number;
  duration: number; // in minutes
  description?: string;
  imageUrl?: string;
  isActive?: boolean;
}

export interface Barber {
  id: string;
  name: string;
  avatar: string;
  phone?: string;
  commissionRate?: number; // porcentagem (0-100) que a profissional recebe sobre o bruto; padrão 100
  workDays?: number[]; // array of numbers [0-6] where 0 is Sunday, 1 is Monday...
  startTime?: string; // e.g. "08:00"
  endTime?: string; // e.g. "19:00"
  blockedDates?: string[]; // array of dates formatted YYYY-MM-DD
  workHours?: string[]; // array of times formatted HH:MM e.g. ["08:00", "08:30"]
}

export const normalizeCommissionRate = (value: unknown): number => {
  if (value === null || value === undefined || value === "") return 100;
  const num = Number(value);
  if (Number.isNaN(num)) return 100;
  return Math.round(Math.min(100, Math.max(0, num)) * 100) / 100;
};

export const DEFAULT_WORK_HOURS = [
  "06:00", "06:30", "07:00", "07:30", "08:00", "08:30", "09:00", "09:30",
  "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30",
  "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "17:30",
  "18:00", "18:30", "19:00", "19:30", "20:00", "20:30", "21:00", "21:30",
  "22:00"
];


export interface Client {
  id: string;
  name: string;
  phone: string;
  email?: string;
  registeredAt: string;
}

export interface Appointment {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  serviceId: string;
  serviceName: string;
  price: number;
  barberId: string;
  barberName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  status: "pending" | "completed" | "cancelled";
  createdAt: string;
}

export interface BarberShopProfile {
  tenantId: string;
  name: string;
  slug?: string;
  logoUrl?: string;
  createdAt?: string;
  subscriptionPlan?: "mensal" | "trimestral" | "semestral" | "anual" | "master";
  subscriptionStatus?: "trial" | "active" | "expired";
  subscriptionExpiresAt?: string;
}

export interface OccupiedSlot {
  barberId: string;
  date: string;
  time: string;
  duration: number;
}

export const sanitizeSlug = (raw: string): string =>
  raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

export const timeToMinutes = (time: string): number => {
  const [hStr, mStr] = (time || "00:00").split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
};

export const resolveServicesDuration = (
  serviceId: string,
  serviceName: string,
  services: Service[]
): number => {
  const ids = (serviceId || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (ids.length > 0) {
    const sumById = services
      .filter((s) => ids.includes(s.id))
      .reduce((acc, s) => acc + (Number(s.duration) || 0), 0);
    if (sumById > 0) return sumById;
  }
  const names = (serviceName || "")
    .split(" + ")
    .map((s) => s.trim())
    .filter(Boolean);
  if (names.length > 0) {
    const sumByName = services
      .filter((s) => names.includes(s.name))
      .reduce((acc, s) => acc + (Number(s.duration) || 0), 0);
    if (sumByName > 0) return sumByName;
  }
  return 30;
};

export const hasTimeOverlap = (
  startA: number,
  durationA: number,
  startB: number,
  durationB: number
): boolean => {
  const endA = startA + Math.max(15, durationA || 30);
  const endB = startB + Math.max(15, durationB || 30);
  return startA < endB && endA > startB;
};

export const isSlotAvailable = (params: {
  slotTime: string;
  serviceDuration: number;
  barberId: string;
  date: string;
  occupiedSlots: OccupiedSlot[];
}): boolean => {
  const { slotTime, serviceDuration, barberId, date, occupiedSlots } = params;
  const newStart = timeToMinutes(slotTime);

  return !occupiedSlots.some((slot) => {
    if (slot.barberId !== barberId || slot.date !== date) return false;
    return hasTimeOverlap(newStart, serviceDuration, timeToMinutes(slot.time), slot.duration);
  });
};

export const findClientConflict = (params: {
  slotTime: string;
  serviceDuration: number;
  date: string;
  clientAppointments: Appointment[];
  services: Service[];
}): Appointment | undefined => {
  const { slotTime, serviceDuration, date, clientAppointments, services } = params;
  const newStart = timeToMinutes(slotTime);

  return clientAppointments.find((apt) => {
    if (apt.status !== "pending" || apt.date !== date) return false;
    const existingDuration = resolveServicesDuration(apt.serviceId, apt.serviceName, services);
    return hasTimeOverlap(newStart, serviceDuration, timeToMinutes(apt.time), existingDuration);
  });
};

const isMissingDbFeatureError = (err: any): boolean => {
  const code = String(err?.code || "");
  const msg = String(err?.message || "").toLowerCase();
  return (
    code === "42883" ||
    code === "42703" ||
    code === "PGRST202" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the function") ||
    msg.includes("column")
  );
};

const isServer = typeof window === "undefined";

export const getCurrentTenantId = (): string => {
  if (isServer) return "default";

  // Se estiver na rota do cliente, prioriza o tenant da barbearia selecionada (mbg_client_tenant)
  const isClientRoute = typeof window !== "undefined" && window.location.pathname.includes("/client");
  if (isClientRoute) {
    const clientTenant = window.localStorage.getItem("mbg_client_tenant");
    if (clientTenant) return clientTenant;
  }

  const sessionItem = window.localStorage.getItem("mbg_session");
  if (sessionItem) {
    try {
      const session = JSON.parse(sessionItem);
      if (session && session.role === "admin" && session.email) {
        return session.email;
      }
    } catch (e) {
      console.error("Erro ao ler sessão:", e);
    }
  }
  const clientTenant = window.localStorage.getItem("mbg_client_tenant");
  return clientTenant || "default";
};

const getTenantKey = (key: string): string => {
  if (key === "mbg_session" || key === "mbg_client_tenant") {
    return key;
  }
  const tenantId = getCurrentTenantId();
  return `${key}_${tenantId}`;
};

const getStorageItem = <T>(key: string, defaultValue: T): T => {
  if (isServer) return defaultValue;
  try {
    const tenantKey = getTenantKey(key);
    const item = window.localStorage.getItem(tenantKey);
    if (item === null || item === "null" || item === "undefined") {
      return defaultValue;
    }
    const parsed = JSON.parse(item);
    if (parsed === null || parsed === undefined) {
      return defaultValue;
    }
    if (Array.isArray(defaultValue) && !Array.isArray(parsed)) {
      return defaultValue;
    }
    return parsed as T;
  } catch (error) {
    console.error("Erro ao ler localStorage:", key, error);
    return defaultValue;
  }
};

const setStorageItem = <T>(key: string, value: T): void => {
  if (isServer) return;
  try {
    const tenantKey = getTenantKey(key);
    window.localStorage.setItem(tenantKey, JSON.stringify(value));
  } catch (error) {
    console.error("Erro ao gravar localStorage:", key, error);
  }
};

// MAPPERS FOR SUPABASE -> DTO
const mapServiceFromDB = (s: any): Service => ({
  id: s.id,
  name: s.name,
  price: Number(s.price),
  duration: s.duration,
  isActive: s.is_active !== false,
});

const mapAppointmentFromDB = (a: any): Appointment => ({
  id: a.id,
  clientId: a.client_id,
  clientName: a.client_name,
  clientPhone: a.client_phone,
  serviceId: a.service_id,
  serviceName: a.service_name,
  price: Number(a.price),
  barberId: a.barber_id,
  barberName: a.barber_name,
  date: a.date,
  time: a.time,
  status: a.status as any,
  createdAt: a.created_at,
});

const mapClientFromDB = (c: any): Client => ({
  id: c.id,
  name: c.name,
  phone: c.phone,
  email: c.email || undefined,
  registeredAt: c.registered_at,
});

const mapBarberFromDB = (b: any): Barber => {
  let workDays = [1, 2, 3, 4, 5, 6];
  if (b.work_days) {
    try {
      workDays = typeof b.work_days === "string" ? JSON.parse(b.work_days) : b.work_days;
    } catch (e) {
      if (typeof b.work_days === "string") {
        workDays = b.work_days.split(",").map(Number).filter((n: any) => !isNaN(n));
      }
    }
  }

  let blockedDates: string[] = [];
  if (b.blocked_dates) {
    try {
      blockedDates = typeof b.blocked_dates === "string" ? JSON.parse(b.blocked_dates) : b.blocked_dates;
    } catch (e) {
      if (typeof b.blocked_dates === "string") {
        blockedDates = b.blocked_dates.split(",").map((s: string) => s.trim()).filter(Boolean);
      }
    }
  }

  let workHours = DEFAULT_WORK_HOURS;
  if (b.work_hours) {
    try {
      workHours = typeof b.work_hours === "string" ? JSON.parse(b.work_hours) : b.work_hours;
    } catch (e) {
      if (typeof b.work_hours === "string") {
        workHours = b.work_hours.split(",").map((s: string) => s.trim()).filter(Boolean);
      }
    }
  }

  return {
    id: b.id,
    name: b.name,
    avatar: b.avatar,
    phone: b.phone || undefined,
    commissionRate: normalizeCommissionRate(b.commission_rate),
    workDays: Array.isArray(workDays) ? workDays : [1, 2, 3, 4, 5, 6],
    startTime: b.start_time || "08:00",
    endTime: b.end_time || "19:00",
    blockedDates: Array.isArray(blockedDates) ? blockedDates : [],
    workHours: Array.isArray(workHours) ? workHours : DEFAULT_WORK_HOURS,
  };
};

// Default data
const defaultBarbers: Barber[] = [
  { id: "b1", name: "GISELLY", avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&h=150&fit=crop&crop=face", phone: "5562993299120", commissionRate: 100, workDays: [1, 2, 3, 4, 5, 6], startTime: "06:00", endTime: "22:00", blockedDates: [], workHours: DEFAULT_WORK_HOURS },
  { id: "b2", name: "ALINE", avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&h=150&fit=crop&crop=face", phone: "5562993299120", commissionRate: 100, workDays: [1, 2, 3, 4, 5, 6], startTime: "06:00", endTime: "22:00", blockedDates: [], workHours: DEFAULT_WORK_HOURS },
  { id: "b3", name: "JULIANA", avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&h=150&fit=crop&crop=face", phone: "5562993299120", commissionRate: 100, workDays: [1, 2, 3, 4, 5, 6], startTime: "06:00", endTime: "22:00", blockedDates: [], workHours: DEFAULT_WORK_HOURS },
  { id: "b4", name: "CAROL", avatar: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&h=150&fit=crop&crop=face", phone: "5562993299120", commissionRate: 100, workDays: [1, 2, 3, 4, 5, 6], startTime: "06:00", endTime: "22:00", blockedDates: [], workHours: DEFAULT_WORK_HOURS },
];

const defaultServices: Service[] = [
  { id: "s1", name: "Manicure (Mão)", price: 30, duration: 30, isActive: true },
  { id: "s2", name: "Pedicure (Pé)", price: 35, duration: 45, isActive: true },
  { id: "s3", name: "Mão + Pé (Casadinha)", price: 60, duration: 75, isActive: true },
  { id: "s4", name: "Design de Sobrancelhas", price: 25, duration: 20, isActive: true },
  { id: "s5", name: "Corte Feminino", price: 70, duration: 40, isActive: true },
  { id: "s6", name: "Escova + Lavado", price: 45, duration: 30, isActive: true },
  { id: "s7", name: "Alongamento de Cílios", price: 120, duration: 90, isActive: true },
  { id: "s8", name: "Progressiva", price: 180, duration: 120, isActive: true },
  { id: "s9", name: "Hidratação Capilar", price: 50, duration: 45, isActive: true },
  { id: "s10", name: "Maquiagem Profissional", price: 100, duration: 60, isActive: true },
];

const defaultClients: Client[] = [];

export const DEFAULT_ADMIN_PHONE = "5562993299120";

export const initDB = () => {
  if (isServer) return;
  const tenantId = getCurrentTenantId();
  if (!window.localStorage.getItem(`mbg_barbers_${tenantId}`)) {
    window.localStorage.setItem(`mbg_barbers_${tenantId}`, JSON.stringify(defaultBarbers));
  }
  if (!window.localStorage.getItem(`mbg_services_${tenantId}`)) {
    window.localStorage.setItem(`mbg_services_${tenantId}`, JSON.stringify(defaultServices));
  }
  if (!window.localStorage.getItem(`mbg_clients_${tenantId}`)) {
    window.localStorage.setItem(`mbg_clients_${tenantId}`, JSON.stringify([]));
  }
  if (!window.localStorage.getItem(`mbg_appointments_${tenantId}`)) {
    window.localStorage.setItem(`mbg_appointments_${tenantId}`, JSON.stringify([]));
  }
};

let isSeedingServices: Promise<any> | null = null;

// --- SERVICES ---
export const getServices = async (): Promise<Service[]> => {
  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const { data, error } = await supabase
        .from("services")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("name", { ascending: true });
      if (error) throw error;

      // Se for um novo tenant e não houver nenhum serviço cadastrado no Supabase,
      // popula com os serviços padrões do sistema de forma segura contra concorrência
      if (data && data.length === 0) {
        if (isSeedingServices) {
          await isSeedingServices;
          const { data: refetchedData } = await supabase
            .from("services")
            .select("*")
            .eq("tenant_id", tenantId)
            .order("name", { ascending: true });
          return (refetchedData || []).map(mapServiceFromDB);
        }

        isSeedingServices = (async () => {
          const servicesToInsert = defaultServices.map(s => ({
            id: `${s.id}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            name: s.name,
            price: s.price,
            duration: s.duration,
            is_active: s.isActive,
            tenant_id: tenantId
          }));

          const { error: insertError } = await supabase
            .from("services")
            .insert(servicesToInsert);

          if (insertError) throw insertError;
          return servicesToInsert;
        })();

        try {
          const inserted = await isSeedingServices;
          return inserted.map(mapServiceFromDB);
        } finally {
          isSeedingServices = null;
        }
      }

      return (data || []).map(mapServiceFromDB);
    } catch (e) {
      console.warn("Erro ao buscar serviços no Supabase, usando localStorage:", e);
    }
  }
  initDB();
  return getStorageItem<Service[]>("mbg_services", defaultServices);
};

export const addService = async (service: Omit<Service, "id">): Promise<Service> => {
  const newService: Service = {
    ...service,
    id: `s_${Date.now()}`,
    isActive: true,
  };

  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const { error } = await supabase.from("services").insert({
        id: newService.id,
        name: newService.name,
        price: newService.price,
        duration: newService.duration,
        is_active: newService.isActive,
        tenant_id: tenantId,
      });
      if (error) throw error;
      toast.success("Serviço adicionado ao Supabase!");
      return newService;
    } catch (e) {
      console.error("Erro ao adicionar serviço no Supabase:", e);
      toast.error("Erro ao salvar no banco online, salvando local...");
    }
  }

  const services = await getServices();
  services.push(newService);
  setStorageItem("mbg_services", services);
  toast.success("Serviço adicionado localmente!");
  return newService;
};

export const updateService = async (updatedService: Service): Promise<void> => {
  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const { error } = await supabase
        .from("services")
        .update({
          name: updatedService.name,
          price: updatedService.price,
          duration: updatedService.duration,
          is_active: updatedService.isActive,
        })
        .eq("id", updatedService.id)
        .eq("tenant_id", tenantId);
      if (error) throw error;
      toast.success("Serviço atualizado no Supabase!");
      return;
    } catch (e) {
      console.error("Erro ao atualizar serviço no Supabase:", e);
    }
  }

  const services = await getServices();
  const index = services.findIndex((s) => s.id === updatedService.id);
  if (index !== -1) {
    services[index] = updatedService;
    setStorageItem("mbg_services", services);
    toast.success("Serviço atualizado localmente!");
  }
};

export const deleteService = async (id: string): Promise<void> => {
  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const { error } = await supabase
        .from("services")
        .delete()
        .eq("id", id)
        .eq("tenant_id", tenantId);
      if (error) throw error;
      toast.success("Serviço removido do Supabase!");
      return;
    } catch (e) {
      console.error("Erro ao excluir serviço no Supabase:", e);
    }
  }

  const services = await getServices();
  const filtered = services.filter((s) => s.id !== id);
  setStorageItem("mbg_services", filtered);
  toast.success("Serviço removido localmente!");
};

let isSeedingBarbers: Promise<any> | null = null;

// --- BARBERS ---
export const getBarbers = async (): Promise<Barber[]> => {
  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const { data, error } = await supabase
        .from("barbers")
        .select("*")
        .eq("tenant_id", tenantId);
      if (error) throw error;

      // Se for um novo tenant e não houver nenhum barbeiro cadastrado no Supabase,
      // popula com os barbeiros padrões do sistema de forma segura contra concorrência
      if (data && data.length === 0) {
        if (isSeedingBarbers) {
          await isSeedingBarbers;
          const { data: refetchedData } = await supabase
            .from("barbers")
            .select("*")
            .eq("tenant_id", tenantId);
          return (refetchedData || []).map(mapBarberFromDB);
        }

        isSeedingBarbers = (async () => {
          const barbersToInsert = defaultBarbers.map(b => ({
            id: `${b.id}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            name: b.name,
            avatar: b.avatar,
            phone: b.phone,
            work_days: JSON.stringify(b.workDays),
            start_time: b.startTime,
            end_time: b.endTime,
            blocked_dates: JSON.stringify(b.blockedDates),
            tenant_id: tenantId
          }));

          const { error: insertError } = await supabase
            .from("barbers")
            .insert(barbersToInsert);

          if (insertError) throw insertError;
          return barbersToInsert;
        })();

        try {
          const inserted = await isSeedingBarbers;
          return inserted.map(mapBarberFromDB);
        } finally {
          isSeedingBarbers = null;
        }
      }

      if (data && data.length > 0) {
        return data.map(mapBarberFromDB);
      }
    } catch (e) {
      console.warn("Erro ao buscar barbeiros no Supabase, usando localStorage:", e);
    }
  }
  initDB();
  return getStorageItem<Barber[]>("mbg_barbers", defaultBarbers);
};

export const MAX_PROFESSIONALS = 6;

export const addBarber = async (barber: Omit<Barber, "id"> & { id?: string }): Promise<Barber> => {
  const currentBarbers = await getBarbers();
  if (currentBarbers.length >= MAX_PROFESSIONALS) {
    toast.error(`Limite máximo de ${MAX_PROFESSIONALS} profissionais atingido.`);
    throw new Error(`Limite de ${MAX_PROFESSIONALS} profissionais atingido.`);
  }

  const newBarber: Barber = {
    ...barber,
    id: barber.id || `b_${Date.now()}`,
    commissionRate: normalizeCommissionRate(barber.commissionRate),
    workHours: barber.workHours || DEFAULT_WORK_HOURS,
  };

  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const basePayload = {
        id: newBarber.id,
        name: newBarber.name,
        avatar: newBarber.avatar,
        phone: newBarber.phone,
        work_days: JSON.stringify(newBarber.workDays || [1, 2, 3, 4, 5, 6]),
        start_time: newBarber.startTime || "08:00",
        end_time: newBarber.endTime || "19:00",
        blocked_dates: JSON.stringify(newBarber.blockedDates || []),
        tenant_id: tenantId,
      };
      const { error } = await supabase.from("barbers").insert({
        ...basePayload,
        work_hours: JSON.stringify(newBarber.workHours || DEFAULT_WORK_HOURS),
        commission_rate: newBarber.commissionRate,
      });
      if (error) {
        if (error.message?.includes("commission_rate") || error.message?.includes("work_hours") || error.code === "P0002" || error.code === "PGRST204" || error.code === "42703") {
          const { error: withoutCommError } = await supabase.from("barbers").insert({
            ...basePayload,
            work_hours: JSON.stringify(newBarber.workHours || DEFAULT_WORK_HOURS),
          });
          if (withoutCommError) {
            if (withoutCommError.message?.includes("work_hours") || withoutCommError.code === "P0002" || withoutCommError.code === "PGRST204" || withoutCommError.code === "42703") {
              const { error: minimalError } = await supabase.from("barbers").insert(basePayload);
              if (minimalError) throw minimalError;
            } else {
              throw withoutCommError;
            }
          }
        } else {
          throw error;
        }
      }
      toast.success("Profissional adicionada no Supabase!");
      return newBarber;
    } catch (e) {
      console.error("Erro ao adicionar profissional no Supabase:", e);
      toast.error("Erro ao salvar no banco online, salvando local...");
    }
  }

  const barbers = await getBarbers();
  barbers.push(newBarber);
  setStorageItem("mbg_barbers", barbers);
  toast.success("Profissional adicionada localmente!");
  return newBarber;
};

export const updateBarber = async (updatedBarber: Barber): Promise<void> => {
  const normalizedBarber: Barber = {
    ...updatedBarber,
    commissionRate: normalizeCommissionRate(updatedBarber.commissionRate),
  };
  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const basePayload = {
        name: normalizedBarber.name,
        avatar: normalizedBarber.avatar,
        phone: normalizedBarber.phone,
        work_days: JSON.stringify(normalizedBarber.workDays || [1, 2, 3, 4, 5, 6]),
        start_time: normalizedBarber.startTime || "08:00",
        end_time: normalizedBarber.endTime || "19:00",
        blocked_dates: JSON.stringify(normalizedBarber.blockedDates || []),
      };
      const { error } = await supabase
        .from("barbers")
        .update({
          ...basePayload,
          work_hours: JSON.stringify(normalizedBarber.workHours || DEFAULT_WORK_HOURS),
          commission_rate: normalizedBarber.commissionRate,
        })
        .eq("id", normalizedBarber.id)
        .eq("tenant_id", tenantId);

      if (error) {
        if (error.message?.includes("commission_rate") || error.message?.includes("work_hours") || error.code === "P0002" || error.code === "PGRST204" || error.code === "42703") {
          const { error: withoutCommError } = await supabase
            .from("barbers")
            .update({
              ...basePayload,
              work_hours: JSON.stringify(normalizedBarber.workHours || DEFAULT_WORK_HOURS),
            })
            .eq("id", normalizedBarber.id)
            .eq("tenant_id", tenantId);
          if (withoutCommError) {
            if (withoutCommError.message?.includes("work_hours") || withoutCommError.code === "P0002" || withoutCommError.code === "PGRST204" || withoutCommError.code === "42703") {
              const { error: minimalError } = await supabase
                .from("barbers")
                .update(basePayload)
                .eq("id", normalizedBarber.id)
                .eq("tenant_id", tenantId);
              if (minimalError) throw minimalError;
            } else {
              throw withoutCommError;
            }
          }
          if ((normalizedBarber.commissionRate ?? 100) !== 100) {
            toast.warning("Dados salvos! Rode o SQL de comissão no Supabase para salvar a % na nuvem.");
          }
        } else {
          throw error;
        }
      }
      toast.success("Profissional atualizada no Supabase!");
      return;
    } catch (e) {
      console.error("Erro ao atualizar profissional no Supabase:", e);
    }
  }

  const barbers = await getBarbers();
  const index = barbers.findIndex((b) => b.id === normalizedBarber.id);
  if (index !== -1) {
    barbers[index] = normalizedBarber;
    setStorageItem("mbg_barbers", barbers);
    toast.success("Profissional atualizada localmente!");
  }
};

export const deleteBarber = async (id: string): Promise<void> => {
  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const { error } = await supabase
        .from("barbers")
        .delete()
        .eq("id", id)
        .eq("tenant_id", tenantId);
      if (error) throw error;
      // Remove eventual foto do atendente no Storage para não acumular arquivos no plano gratuito
      const safeTenant = sanitizeStorageKey(tenantId);
      const safeBarber = sanitizeStorageKey(id);
      supabase.storage
        .from("clinic-logos")
        .remove([`avatars/avatar_${safeTenant}_${safeBarber}.webp`, `avatars/avatar_${safeTenant}_${safeBarber}.png`])
        .catch(() => { });
      toast.success("Profissional removida do Supabase!");
      return;
    } catch (e) {
      console.error("Erro ao excluir profissional no Supabase:", e);
    }
  }

  const barbers = await getBarbers();
  const filtered = barbers.filter((b) => b.id !== id);
  setStorageItem("mbg_barbers", filtered);
  toast.success("Profissional removida localmente!");
};

// --- CLIENTS ---
export const getClients = async (): Promise<Client[]> => {
  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const { data, error } = await supabase
        .from("clients")
        .select("*")
        .eq("tenant_id", tenantId);
      if (error) throw error;
      return (data || []).map(mapClientFromDB);
    } catch (e) {
      console.warn("Erro ao buscar clientes no Supabase:", e);
    }
  }
  initDB();
  return getStorageItem<Client[]>("mbg_clients", defaultClients);
};

export const addClient = async (name: string, phone: string, email?: string): Promise<Client> => {
  const tenantId = getCurrentTenantId();
  const newClient: Client = {
    id: `c_${Date.now()}`,
    name,
    phone,
    email,
    registeredAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured) {
    try {
      const { data: rpcClient, error: rpcError } = await supabase.rpc("upsert_client_public", {
        target_id: newClient.id,
        target_tenant_id: tenantId,
        target_name: newClient.name,
        target_phone: newClient.phone,
        target_email: newClient.email || null,
      });
      if (!rpcError && rpcClient) {
        const row = Array.isArray(rpcClient) ? rpcClient[0] : rpcClient;
        if (row) return mapClientFromDB(row);
      }
      if (rpcError && !isMissingDbFeatureError(rpcError)) {
        throw rpcError;
      }

      // Fallback caso a função RPC ainda não tenha sido criada no Supabase
      const { data: existing } = await supabase
        .from("clients")
        .select("*")
        .eq("tenant_id", tenantId)
        .eq("phone", phone)
        .maybeSingle();

      if (existing) {
        return mapClientFromDB(existing);
      }

      const { error } = await supabase.from("clients").upsert({
        id: newClient.id,
        name: newClient.name,
        phone: newClient.phone,
        email: newClient.email,
        registered_at: newClient.registeredAt,
        tenant_id: tenantId,
      }, {
        onConflict: 'tenant_id,phone'
      });

      if (error) throw error;
      return newClient;
    } catch (e) {
      console.error("Erro ao cadastrar cliente no Supabase:", e);
    }
  }

  const clients = await getClients();
  const existing = clients.find((c) => c.phone === phone);
  if (existing) return existing;

  clients.push(newClient);
  setStorageItem("mbg_clients", clients);
  return newClient;
};

export const updateClient = async (updatedClient: Client): Promise<void> => {
  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const { error } = await supabase
        .from("clients")
        .update({
          name: updatedClient.name,
          phone: updatedClient.phone,
          email: updatedClient.email,
        })
        .eq("id", updatedClient.id)
        .eq("tenant_id", tenantId);
      if (error) throw error;
      toast.success("Cliente atualizado no servidor!");
      return;
    } catch (e) {
      console.error("Erro ao atualizar cliente no Supabase:", e);
    }
  }

  const clients = await getClients();
  const index = clients.findIndex((c) => c.id === updatedClient.id);
  if (index !== -1) {
    clients[index] = updatedClient;
    setStorageItem("mbg_clients", clients);
    toast.success("Cliente atualizado localmente!");
  }
};

export const deleteClient = async (id: string): Promise<void> => {
  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const { error } = await supabase
        .from("clients")
        .delete()
        .eq("id", id)
        .eq("tenant_id", tenantId);
      if (error) throw error;
      toast.success("Cliente excluído no servidor!");
      return;
    } catch (e) {
      console.error("Erro ao excluir cliente no Supabase:", e);
    }
  }

  const clients = await getClients();
  const filtered = clients.filter((c) => c.id !== id);
  setStorageItem("mbg_clients", filtered);
  toast.success("Cliente excluído localmente!");
};

// --- APPOINTMENTS ---
export const getAppointments = async (): Promise<Appointment[]> => {
  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const { data, error } = await supabase
        .from("appointments")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("date", { ascending: false })
        .order("time", { ascending: false });
      if (error) throw error;
      return (data || []).map(mapAppointmentFromDB);
    } catch (e) {
      console.warn("Erro ao buscar agendamentos no Supabase:", e);
    }
  }
  initDB();
  return getStorageItem<Appointment[]>("mbg_appointments", []);
};

export const getOccupiedSlotsForBooking = async (date?: string): Promise<OccupiedSlot[]> => {
  const tenantId = getCurrentTenantId();
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.rpc("get_public_occupied_slots", {
        target_tenant_id: tenantId,
        target_date: date || null,
      });
      if (!error && Array.isArray(data)) {
        return data.map((row: any) => ({
          barberId: row.barber_id,
          date: row.date,
          time: row.time,
          duration: Number(row.duration) || 30,
        }));
      }
      if (error && !isMissingDbFeatureError(error)) {
        console.warn("Erro ao buscar horários ocupados via RPC:", error);
      }
    } catch (e) {
      console.warn("Fallback para leitura direta de horários ocupados:", e);
    }
  }

  // Fallback local ou enquanto a RPC não existir no Supabase
  const [apts, services] = await Promise.all([getAppointments(), getServices()]);
  return apts
    .filter((a) => a.status !== "cancelled" && (!date || a.date === date))
    .map((a) => ({
      barberId: a.barberId,
      date: a.date,
      time: a.time,
      duration: resolveServicesDuration(a.serviceId, a.serviceName, services),
    }));
};

export const getClientAppointments = async (clientPhone: string): Promise<Appointment[]> => {
  const cleanPhone = (clientPhone || "").replace(/\D/g, "");
  if (!cleanPhone) return [];
  const tenantId = getCurrentTenantId();
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.rpc("get_client_appointments", {
        target_tenant_id: tenantId,
        target_phone: cleanPhone,
      });
      if (!error && Array.isArray(data)) {
        return data.map(mapAppointmentFromDB);
      }
      if (error && !isMissingDbFeatureError(error)) {
        throw error;
      }
    } catch (e) {
      console.warn("Fallback para getAppointments ao consultar agendamentos do cliente:", e);
    }
  }

  const all = await getAppointments();
  return all.filter((a) => a.clientPhone === cleanPhone);
};

export const cancelClientAppointment = async (id: string, clientPhone: string): Promise<void> => {
  const tenantId = getCurrentTenantId();
  if (isSupabaseConfigured) {
    try {
      const { error } = await supabase.rpc("cancel_client_appointment", {
        target_tenant_id: tenantId,
        target_phone: clientPhone,
        target_apt_id: id,
      });
      if (!error) {
        toast.error("Agendamento cancelado no Supabase.");
        return;
      }
      if (!isMissingDbFeatureError(error)) {
        throw error;
      }
    } catch (e) {
      console.warn("Fallback para cancelamento direto:", e);
    }
  }
  await updateAppointmentStatus(id, "cancelled");
};

export const addAppointment = async (
  appointment: Omit<Appointment, "id" | "createdAt" | "status">,
  serviceDuration?: number
): Promise<Appointment> => {
  const cleanPhone = (appointment.clientPhone || "").replace(/\D/g, "");
  const normalizedAppointment = { ...appointment, clientPhone: cleanPhone || appointment.clientPhone };

  // Verifica conflito com a profissional E com outro agendamento do mesmo cliente no mesmo horário
  const [occupiedSlots, clientApts, services] = await Promise.all([
    getOccupiedSlotsForBooking(normalizedAppointment.date),
    getClientAppointments(normalizedAppointment.clientPhone),
    getServices(),
  ]);
  const resolvedDuration =
    serviceDuration ||
    resolveServicesDuration(normalizedAppointment.serviceId, normalizedAppointment.serviceName, services);

  if (
    !isSlotAvailable({
      slotTime: normalizedAppointment.time,
      serviceDuration: resolvedDuration,
      barberId: normalizedAppointment.barberId,
      date: normalizedAppointment.date,
      occupiedSlots,
    })
  ) {
    throw new Error("Este horário conflita com outro agendamento já existente para esta profissional!");
  }

  const clientConflict = findClientConflict({
    slotTime: normalizedAppointment.time,
    serviceDuration: resolvedDuration,
    date: normalizedAppointment.date,
    clientAppointments: clientApts,
    services,
  });
  if (clientConflict) {
    throw new Error(
      `Você já possui um agendamento às ${clientConflict.time} com ${clientConflict.barberName} neste horário! Escolha outro horário.`
    );
  }

  // Register client
  await addClient(normalizedAppointment.clientName, normalizedAppointment.clientPhone);

  const newApt: Appointment = {
    ...normalizedAppointment,
    id: `apt_${Date.now()}`,
    status: "pending",
    createdAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const { error } = await supabase.from("appointments").insert({
        id: newApt.id,
        client_id: newApt.clientId,
        client_name: newApt.clientName,
        client_phone: newApt.clientPhone,
        service_id: newApt.serviceId,
        service_name: newApt.serviceName,
        price: newApt.price,
        barber_id: newApt.barberId,
        barber_name: newApt.barberName,
        date: newApt.date,
        time: newApt.time,
        status: newApt.status,
        created_at: newApt.createdAt,
        tenant_id: tenantId,
      });
      if (error) throw error;
      toast.success("Agendamento efetuado no Supabase!");
      triggerWhatsAppNotification(newApt);
      return newApt;
    } catch (e: any) {
      if (e?.code === "P0001") {
        throw new Error(e?.message || "Conflito de horário para este agendamento.");
      }
      console.warn("Erro ao adicionar agendamento no Supabase, salvando localmente:", e);
    }
  }

  const apts = await getAppointments();
  apts.unshift(newApt);
  setStorageItem("mbg_appointments", apts);
  toast.success("Agendamento efetuado localmente!");
  triggerWhatsAppNotification(newApt);
  return newApt;
};

export const triggerWhatsAppNotification = async (appointment: Appointment) => {
  const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL;
  const apiToken = import.meta.env.VITE_WHATSAPP_API_TOKEN;

  if (apiUrl && apiToken) {
    try {
      const barbers = await getBarbers();
      const barber = barbers.find((b) => b.id === appointment.barberId);
      const targetPhone = barber?.phone || DEFAULT_ADMIN_PHONE;

      const tenantId = getCurrentTenantId();
      const shopProfile = await getBarberShopProfile(tenantId);
      const shopName = (shopProfile?.name || "BellaDonna Studio GO").toUpperCase();

      const dateStr = new Date(appointment.date + "T12:00:00").toLocaleDateString("pt-BR");
      const messageText = `Olá, ${appointment.barberName}! Você tem um novo agendamento no *${shopName}*:\n\n` +
        `👤 Cliente: ${appointment.clientName}\n` +
        `📞 Telefone: ${appointment.clientPhone}\n` +
        `💇 Serviço: ${appointment.serviceName}\n` +
        `💰 Preço: R$ ${appointment.price.toFixed(2)}\n` +
        `📅 Data: ${dateStr}\n` +
        `⏰ Horário: ${appointment.time}`;

      const response = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiToken}`,
          "Client-Token": apiToken,
          "x-api-key": apiToken,
        },
        body: JSON.stringify({
          number: targetPhone,
          to: targetPhone,
          phone: targetPhone,
          message: messageText,
          text: messageText,
        }),
      });

      if (!response.ok) {
        console.warn("Falha ao enviar notificação automática via gateway:", response.statusText);
      } else {
        console.log("Notificação automática enviada com sucesso!");
      }
    } catch (error) {
      console.error("Erro na notificação automática de WhatsApp:", error);
    }
  }
};

export const updateAppointmentStatus = async (
  id: string,
  status: "completed" | "cancelled" | "pending"
): Promise<void> => {
  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const { error } = await supabase
        .from("appointments")
        .update({ status })
        .eq("id", id)
        .eq("tenant_id", tenantId);
      if (error) throw error;

      if (status === "completed") {
        toast.success("Agendamento concluído no Supabase!");
      } else if (status === "cancelled") {
        toast.error("Agendamento cancelado no Supabase.");
      }
      return;
    } catch (e) {
      console.error("Erro ao atualizar agendamento no Supabase:", e);
      throw e;
    }
  }

  const apts = await getAppointments();
  const index = apts.findIndex((a) => a.id === id);
  if (index !== -1) {
    apts[index].status = status;
    setStorageItem("mbg_appointments", apts);
    if (status === "completed") {
      toast.success("Agendamento concluído localmente!");
    } else if (status === "cancelled") {
      toast.error("Agendamento cancelado localmente.");
    }
  }
};

// --- AUTH ---
export interface UserSession {
  role: "admin" | "client";
  name: string;
  phone?: string;
  email?: string;
}

export const getCurrentUser = (): UserSession | null => {
  return getStorageItem<UserSession | null>("mbg_session", null);
};

export const setCurrentUser = (session: UserSession) => {
  setStorageItem("mbg_session", session);
};

export const logout = () => {
  if (isServer) return;
  window.localStorage.removeItem("mbg_session");
  toast.info("Sessão encerrada.");
};

export const resetLocalDB = async () => {
  if (isServer) return;
  const tenantId = getCurrentTenantId();

  if (isSupabaseConfigured) {
    try {
      // Deleta TODOS os agendamentos no Supabase para o tenant atual
      const { error } = await supabase
        .from("appointments")
        .delete()
        .eq("tenant_id", tenantId);
      if (error) throw error;
    } catch (e) {
      console.error("Erro ao limpar todos os agendamentos no Supabase no reset:", e);
      toast.error("Erro ao sincronizar reset com o servidor.");
      return;
    }
  }

  const appointmentsKey = `mbg_appointments_${tenantId}`;
  window.localStorage.setItem(appointmentsKey, JSON.stringify([]));
  toast.success("Histórico de atendimentos e faturamento zerados com sucesso!");
};

export const deleteClientAppointments = async (clientPhone: string): Promise<void> => {
  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      const { error: rpcError } = await supabase.rpc("delete_client_appointments_by_phone", {
        target_tenant_id: tenantId,
        target_phone: clientPhone,
      });
      if (!rpcError) {
        toast.success("Histórico limpo no Supabase!");
        return;
      }
      if (!isMissingDbFeatureError(rpcError)) {
        throw rpcError;
      }

      const { error } = await supabase
        .from("appointments")
        .delete()
        .eq("tenant_id", tenantId)
        .eq("client_phone", clientPhone)
        .neq("status", "completed");
      if (error) throw error;
      toast.success("Histórico limpo no Supabase!");
      return;
    } catch (e) {
      console.error("Erro ao limpar histórico no Supabase:", e);
      throw e;
    }
  }

  const tenantId = getCurrentTenantId();
  const appointmentsKey = `mbg_appointments_${tenantId}`;
  const appointmentsStr = window.localStorage.getItem(appointmentsKey);
  if (appointmentsStr) {
    try {
      const appointments = JSON.parse(appointmentsStr) as Appointment[];
      const filtered = appointments.filter((a) => a.clientPhone !== clientPhone || a.status === "completed");
      window.localStorage.setItem(appointmentsKey, JSON.stringify(filtered));
      toast.success("Histórico limpo localmente!");
    } catch (e) {
      console.error("Erro ao limpar histórico local:", e);
    }
  }
};

// --- SUBSCRIPTION & TRIAL ---
export interface TenantConfig {
  registeredAt: string;
  subscriptionPlan?: "mensal" | "trimestral" | "semestral" | "anual" | "master";
  subscriptionStatus: "trial" | "active" | "expired";
  subscriptionExpiresAt?: string;
}

export const getTenantConfig = (): TenantConfig => {
  if (isServer) {
    return { registeredAt: new Date().toISOString(), subscriptionStatus: "expired" };
  }
  const tenantId = getCurrentTenantId();

  if (tenantId === "gleidmircristino@hotmail.com") {
    return {
      registeredAt: new Date().toISOString(),
      subscriptionStatus: "active",
      subscriptionPlan: "master",
      subscriptionExpiresAt: undefined,
    };
  }

  const key = `mbg_tenant_config_${tenantId}`;

  // Tenta carregar do localStorage
  const stored = window.localStorage.getItem(key);
  let config: TenantConfig | null = null;
  if (stored) {
    try {
      config = JSON.parse(stored) as TenantConfig;
    } catch (e) {
      console.error("Erro ao parsear TenantConfig:", e);
    }
  }

  // Tenta obter a data de criação real do perfil da barbearia para sincronizar registeredAt
  const profileKey = `mbg_profile_${tenantId}`;
  const profileStored = window.localStorage.getItem(profileKey);
  let dbRegisteredAt: string | null = null;
  if (profileStored) {
    try {
      const prof = JSON.parse(profileStored);
      if (prof && prof.createdAt) {
        dbRegisteredAt = prof.createdAt;
      }
    } catch (e) {
      console.error("Erro ao ler data de registro do perfil:", e);
    }
  }

  const finalRegisteredAt = dbRegisteredAt || (config ? config.registeredAt : null) || new Date().toISOString();

  const finalConfig: TenantConfig = {
    registeredAt: finalRegisteredAt,
    subscriptionStatus: config ? config.subscriptionStatus : "expired",
    subscriptionPlan: config ? config.subscriptionPlan : undefined,
    subscriptionExpiresAt: config ? config.subscriptionExpiresAt : undefined,
  };

  window.localStorage.setItem(key, JSON.stringify(finalConfig));
  return finalConfig;
};

export const updateTenantConfig = (config: TenantConfig) => {
  if (isServer) return;
  const tenantId = getCurrentTenantId();
  const key = `mbg_tenant_config_${tenantId}`;
  window.localStorage.setItem(key, JSON.stringify(config));
};

export interface SubscriptionCheck {
  status: "trial" | "active" | "expired";
  daysLeft: number;
  plan?: "mensal" | "trimestral" | "semestral" | "anual" | "master";
}

export const checkSubscriptionStatus = (): SubscriptionCheck => {
  const config = getTenantConfig();
  const now = new Date();

  // Se for master/premium permanente
  if (config.subscriptionStatus === "active" && config.subscriptionPlan === "master") {
    return { status: "active", daysLeft: 9999, plan: "master" };
  }

  // Se possuir assinatura ativa
  if (config.subscriptionStatus === "active" && config.subscriptionExpiresAt) {
    const expiresAt = new Date(config.subscriptionExpiresAt);
    if (now > expiresAt) {
      // Expirou
      const expiredConfig: TenantConfig = {
        ...config,
        subscriptionStatus: "expired",
      };
      updateTenantConfig(expiredConfig);
      return { status: "expired", daysLeft: 0, plan: config.subscriptionPlan };
    } else {
      const diffTime = Math.abs(expiresAt.getTime() - now.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return { status: "active", daysLeft: diffDays, plan: config.subscriptionPlan };
    }
  }

  // Se estiver no período de testes (trial)
  if (config.subscriptionStatus === "trial") {
    const regDate = new Date(config.registeredAt);
    const trialEndDate = new Date(regDate.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 dias

    if (now > trialEndDate) {
      // O período de testes acabou
      const expiredConfig: TenantConfig = {
        ...config,
        subscriptionStatus: "expired",
      };
      updateTenantConfig(expiredConfig);
      return { status: "expired", daysLeft: 0, plan: config.subscriptionPlan };
    } else {
      const diffTime = Math.abs(trialEndDate.getTime() - now.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return { status: "trial", daysLeft: diffDays, plan: config.subscriptionPlan };
    }
  }

  return { status: config.subscriptionStatus, daysLeft: 0, plan: config.subscriptionPlan };
};

export const activateSubscription = async (code: string): Promise<boolean> => {
  const cleanCode = code.trim().toUpperCase();
  const config = getTenantConfig();
  let daysToAdd = 0;
  let plan: "mensal" | "trimestral" | "semestral" | "anual" | "master" | null = null;

  switch (cleanCode) {
    case "ATIVA_MEN_MBG":
      daysToAdd = 30;
      plan = "mensal";
      break;
    case "ATIVA_TRI_MBG":
      daysToAdd = 90;
      plan = "trimestral";
      break;
    case "ATIVA_SEM_MBG":
      daysToAdd = 180;
      plan = "semestral";
      break;
    case "ATIVA_ANU_MBG":
      daysToAdd = 365;
      plan = "anual";
      break;
    case "MASTER_MBG_VIP":
      plan = "master";
      break;
    default:
      return false; // Código inválido
  }

  const now = new Date();
  let baseDate = now;

  // Se for assinatura ativa que ainda não venceu, soma a ela
  if (config.subscriptionStatus === "active" && config.subscriptionExpiresAt) {
    const currentExpiry = new Date(config.subscriptionExpiresAt);
    if (currentExpiry > now) {
      baseDate = currentExpiry;
    }
  }
  // Se estiver no período de testes (trial) e restar tempo, soma ao tempo restante do trial
  else if (config.subscriptionStatus === "trial" && config.registeredAt) {
    const regDate = new Date(config.registeredAt);
    const trialEndDate = new Date(regDate.getTime() + 30 * 24 * 60 * 60 * 1000);
    if (trialEndDate > now) {
      baseDate = trialEndDate;
    }
  }

  let expiresAtStr: string | undefined;
  if (plan !== "master") {
    const newExpiry = new Date(baseDate.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
    expiresAtStr = newExpiry.toISOString();
  }

  const updatedConfig: TenantConfig = {
    ...config,
    subscriptionStatus: "active",
    subscriptionPlan: plan!,
    subscriptionExpiresAt: expiresAtStr,
  };

  updateTenantConfig(updatedConfig);

  // Sincroniza com o Supabase se estiver configurado
  if (isSupabaseConfigured) {
    try {
      const tenantId = getCurrentTenantId();
      await supabase
        .from("barber_shops")
        .update({
          subscription_plan: plan,
          subscription_status: "active",
          subscription_expires_at: expiresAtStr,
        })
        .eq("tenant_id", tenantId);
    } catch (e) {
      console.error("Erro ao sincronizar ativação de assinatura com Supabase:", e);
    }
  }

  return true;
};

export interface BarberMonthlyItem {
  name: string;
  commissionRate: number;
  bruto: number;
  liquido: number;
  salao: number;
  atendimentos: number;
}

export interface BarberMonthlyPerformance {
  items: BarberMonthlyItem[];
  monthLabel: string;
  shortMonthLabel: string;
  periodLabel: string;
  daysInMonth: number;
  totalBruto: number;
  totalLiquido: number;
  totalSalao: number;
}

const FULL_MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
const SHORT_MONTH_NAMES = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

/**
 * Calcula o fechamento mensal exato por colaborador do dia 01 até o último dia real
 * do mês (28/29 em fevereiro bissexto, 30 ou 31 nos demais meses), separando Bruto e Líquido.
 */
export const calculateBarberMonthlyPerformance = (
  appointments: Appointment[],
  barbers: Barber[],
  year: number,
  monthIndex: number
): BarberMonthlyPerformance => {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const mm = String(monthIndex + 1).padStart(2, "0");
  const monthStartStr = `${year}-${mm}-01`;
  const monthEndStr = `${year}-${mm}-${String(daysInMonth).padStart(2, "0")}`;

  const sums: Record<string, { bruto: number; count: number; rate: number }> = {};
  const rateById = new Map<string, number>();
  const rateByName = new Map<string, number>();

  barbers.forEach((b) => {
    const rate = normalizeCommissionRate(b.commissionRate);
    rateById.set(b.id, rate);
    rateByName.set(b.name, rate);
    sums[b.name] = { bruto: 0, count: 0, rate };
  });

  appointments.forEach((apt) => {
    if (apt.status !== "completed") return;
    if (!apt.date || apt.date < monthStartStr || apt.date > monthEndStr) return;

    const price = Number(apt.price) || 0;
    const rate = rateById.get(apt.barberId) ?? rateByName.get(apt.barberName) ?? 100;
    if (!sums[apt.barberName]) {
      sums[apt.barberName] = { bruto: 0, count: 0, rate };
    }
    sums[apt.barberName].bruto += price;
    sums[apt.barberName].count += 1;
  });

  const round2 = (n: number) => Math.round(n * 100) / 100;
  let totalBruto = 0;
  let totalLiquido = 0;
  let totalSalao = 0;

  const items: BarberMonthlyItem[] = Object.entries(sums).map(([name, data]) => {
    const bruto = round2(data.bruto);
    const liquido = round2(bruto * (data.rate / 100));
    const salao = round2(bruto - liquido);
    totalBruto = round2(totalBruto + bruto);
    totalLiquido = round2(totalLiquido + liquido);
    totalSalao = round2(totalSalao + salao);
    return {
      name,
      commissionRate: data.rate,
      bruto,
      liquido,
      salao,
      atendimentos: data.count,
    };
  });

  return {
    items,
    monthLabel: `${FULL_MONTH_NAMES[monthIndex]}/${year}`,
    shortMonthLabel: `${SHORT_MONTH_NAMES[monthIndex]}/${year}`,
    periodLabel: `01/${mm} a ${String(daysInMonth).padStart(2, "0")}/${mm}/${year}`,
    daysInMonth,
    totalBruto,
    totalLiquido,
    totalSalao,
  };
};

// --- STATS ---
export interface DashboardStats {
  dailyEarnings: number;
  weeklyEarnings: number;
  monthlyEarnings: number;
  yearlyEarnings: number;
  registeredClients: number;
  completedServices: number;
  monthlyHistory: { name: string; faturamento: number }[];
  barberPerformance: { name: string; faturamento: number; atendimentos: number }[];
  servicePopularity: { name: string; valor: number }[];
}

export const getDashboardStats = async (
  preFetchedAppointments?: Appointment[],
  preFetchedClients?: Client[],
  preFetchedBarbers?: Barber[]
): Promise<DashboardStats> => {
  const appointments = preFetchedAppointments || await getAppointments();
  const clients = preFetchedClients || await getClients();
  const barbers = preFetchedBarbers || await getBarbers();

  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const todayStr = `${year}-${month}-${day}`;

  let dailyEarnings = 0;
  let weeklyEarnings = 0;
  let monthlyEarnings = 0;
  let yearlyEarnings = 0;
  let completedServices = 0;

  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(now.getDate() - 7);
  oneWeekAgo.setHours(0, 0, 0, 0);

  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfYear = new Date(now.getFullYear(), 0, 1);

  const monthlySums: { [key: string]: number } = {};
  const barberSums: { [key: string]: { value: number; count: number } } = {};
  const servicePopularity: { [key: string]: number } = {};

  const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${monthNames[d.getMonth()]} ${d.getFullYear().toString().substring(2)}`;
    monthlySums[key] = 0;
  }

  barbers.forEach((b) => {
    barberSums[b.name] = { value: 0, count: 0 };
  });

  appointments.forEach((apt) => {
    if (apt.status !== "completed") return;

    completedServices++;
    const aptPrice = apt.price || 0;
    const aptDateStr = apt.date;
    const aptDate = new Date(aptDateStr + "T12:00:00");

    if (aptDateStr === todayStr) {
      dailyEarnings += aptPrice;
    }
    if (aptDate >= oneWeekAgo && aptDateStr <= todayStr) {
      weeklyEarnings += aptPrice;
    }
    if (aptDate >= startOfMonth && aptDate.getFullYear() === now.getFullYear() && aptDate.getMonth() === now.getMonth()) {
      monthlyEarnings += aptPrice;
    }
    if (aptDate >= startOfYear && aptDate.getFullYear() === now.getFullYear()) {
      yearlyEarnings += aptPrice;
    }

    const mKey = `${monthNames[aptDate.getMonth()]} ${aptDate.getFullYear().toString().substring(2)}`;
    if (mKey in monthlySums) {
      monthlySums[mKey] += aptPrice;
    }

    const bName = apt.barberName;
    if (barberSums[bName]) {
      barberSums[bName].value += aptPrice;
      barberSums[bName].count += 1;
    } else {
      barberSums[bName] = { value: aptPrice, count: 1 };
    }

    const sName = apt.serviceName;
    servicePopularity[sName] = (servicePopularity[sName] || 0) + 1;
  });

  const monthlyHistory = Object.entries(monthlySums).map(([name, faturamento]) => ({
    name,
    faturamento,
  }));

  const barberPerformance = Object.entries(barberSums).map(([name, stats]) => ({
    name,
    faturamento: stats.value,
    atendimentos: stats.count,
  }));

  const popularServices = Object.entries(servicePopularity)
    .map(([name, valor]) => ({ name, valor }))
    .sort((a, b) => b.valor - a.valor)
    .slice(0, 5);

  return {
    dailyEarnings,
    weeklyEarnings,
    monthlyEarnings,
    yearlyEarnings,
    registeredClients: clients.length,
    completedServices,
    monthlyHistory,
    barberPerformance,
    servicePopularity: popularServices,
  };
};

// --- SALON PROFILE ---
export const getBarberShopProfile = async (tenantOrSlug: string): Promise<BarberShopProfile | null> => {
  const cleanLookup = (tenantOrSlug || "").trim();
  if (!cleanLookup) return null;

  if (isSupabaseConfigured) {
    try {
      let data: any = null;
      let error: any = null;

      if (cleanLookup.includes("@") || cleanLookup === "default") {
        const res = await supabase
          .from("barber_shops")
          .select("*")
          .eq("tenant_id", cleanLookup)
          .maybeSingle();
        data = res.data;
        error = res.error;
      } else {
        // Primeiro tenta buscar pelo link amigável (slug); se a coluna slug ainda não existir, faz fallback
        const slugRes = await supabase
          .from("barber_shops")
          .select("*")
          .eq("slug", cleanLookup.toLowerCase())
          .maybeSingle();
        if (slugRes.error && isMissingDbFeatureError(slugRes.error)) {
          const fallbackRes = await supabase
            .from("barber_shops")
            .select("*")
            .eq("tenant_id", cleanLookup)
            .maybeSingle();
          data = fallbackRes.data;
          error = fallbackRes.error;
        } else if (!slugRes.data && !slugRes.error) {
          const fallbackRes = await supabase
            .from("barber_shops")
            .select("*")
            .eq("tenant_id", cleanLookup)
            .maybeSingle();
          data = fallbackRes.data;
          error = fallbackRes.error;
        } else {
          data = slugRes.data;
          error = slugRes.error;
        }
      }

      if (error) throw error;

      if (!data && cleanLookup === "gleidmircristino@hotmail.com") {
        try {
          const { data: inserted, error: insertError } = await supabase
            .from("barber_shops")
            .insert({
              tenant_id: cleanLookup,
              name: "BellaDonna Studio GO",
              subscription_plan: "master",
              subscription_status: "active",
            })
            .select()
            .maybeSingle();

          if (!insertError && inserted) {
            data = inserted;
          }
        } catch (e) {
          console.error("Erro ao criar perfil master no Supabase:", e);
        }
      }

      if (data) {
        const tenantId = data.tenant_id;
        const prof: BarberShopProfile = {
          tenantId,
          name: data.name,
          slug: data.slug || undefined,
          logoUrl: data.logo_url || undefined,
          createdAt: data.created_at,
          subscriptionPlan: tenantId === "gleidmircristino@hotmail.com" ? "master" : (data.subscription_plan || "mensal"),
          subscriptionStatus: tenantId === "gleidmircristino@hotmail.com" ? "active" : (data.subscription_status || "expired"),
          subscriptionExpiresAt: data.subscription_expires_at || undefined,
        };
        if (!isServer) {
          const configKey = `mbg_tenant_config_${tenantId}`;
          const currentConfigStr = window.localStorage.getItem(configKey);
          let isRecreated = false;
          if (currentConfigStr) {
            try {
              const currentConfig = JSON.parse(currentConfigStr);
              if (currentConfig.registeredAt && data.created_at) {
                const localRegTime = new Date(currentConfig.registeredAt).getTime();
                const dbRegTime = new Date(data.created_at).getTime();
                if (Math.abs(dbRegTime - localRegTime) > 5000) {
                  isRecreated = true;
                }
              }
            } catch (e) { }
          }

          if (isRecreated) {
            console.log("Tenant was recreated on Supabase. Clearing stale local cache...");
            window.localStorage.removeItem(`mbg_profile_${tenantId}`);
            window.localStorage.removeItem(`mbg_tenant_config_${tenantId}`);
            window.localStorage.removeItem(`mbg_barbers_${tenantId}`);
            window.localStorage.removeItem(`mbg_services_${tenantId}`);
            window.localStorage.removeItem(`mbg_clients_${tenantId}`);
            window.localStorage.removeItem(`mbg_appointments_${tenantId}`);

            const localSessionStr = window.localStorage.getItem("mbg_session");
            if (localSessionStr) {
              try {
                const localSession = JSON.parse(localSessionStr);
                if (localSession && localSession.role === "client") {
                  window.localStorage.removeItem("mbg_session");
                }
              } catch (e) { }
            }
          }

          window.localStorage.setItem(`mbg_profile_${tenantId}`, JSON.stringify(prof));
          if (cleanLookup !== tenantId) {
            window.localStorage.setItem(`mbg_profile_${cleanLookup}`, JSON.stringify(prof));
          }

          const updatedConfig: TenantConfig = {
            registeredAt: data.created_at || new Date().toISOString(),
            subscriptionPlan: tenantId === "gleidmircristino@hotmail.com" ? "master" : (data.subscription_plan || undefined),
            subscriptionStatus: tenantId === "gleidmircristino@hotmail.com" ? "active" : (data.subscription_status || "expired"),
            subscriptionExpiresAt: data.subscription_expires_at || undefined,
          };
          window.localStorage.setItem(configKey, JSON.stringify(updatedConfig));
        }
        return prof;
      } else {
        // Se foi excluído do servidor, limpa as chaves locais associadas a esse tenant
        if (!isServer) {
          window.localStorage.removeItem(`mbg_profile_${cleanLookup}`);
          window.localStorage.removeItem(`mbg_tenant_config_${cleanLookup}`);
          window.localStorage.removeItem(`mbg_barbers_${cleanLookup}`);
          window.localStorage.removeItem(`mbg_services_${cleanLookup}`);
          window.localStorage.removeItem(`mbg_clients_${cleanLookup}`);
          window.localStorage.removeItem(`mbg_appointments_${cleanLookup}`);
        }
      }
      return null;
    } catch (e) {
      console.warn("Erro ao buscar perfil do salão no Supabase:", e);
    }
  }

  // Fallback local
  if (!isServer) {
    const stored = window.localStorage.getItem(`mbg_profile_${cleanLookup}`);
    if (stored) {
      try {
        const prof = JSON.parse(stored) as BarberShopProfile;
        if (prof.tenantId === "gleidmircristino@hotmail.com" || cleanLookup === "gleidmircristino@hotmail.com") {
          prof.subscriptionPlan = "master";
          prof.subscriptionStatus = "active";
        }
        return prof;
      } catch (e) {
        console.error("Erro ao ler perfil local:", e);
      }
    }

    if (cleanLookup === "gleidmircristino@hotmail.com") {
      const prof: BarberShopProfile = {
        tenantId: cleanLookup,
        name: "BellaDonna Studio GO",
        subscriptionPlan: "master",
        subscriptionStatus: "active",
      };
      window.localStorage.setItem(`mbg_profile_${cleanLookup}`, JSON.stringify(prof));
      return prof;
    }
  }
  return null;
};

export const updateBarberShopProfile = async (profile: BarberShopProfile): Promise<void> => {
  const cleanSlug = profile.slug ? sanitizeSlug(profile.slug) : undefined;
  const normalizedProfile: BarberShopProfile = {
    ...profile,
    slug: cleanSlug || undefined,
  };

  if (isSupabaseConfigured) {
    try {
      const { error } = await supabase
        .from("barber_shops")
        .upsert({
          tenant_id: normalizedProfile.tenantId,
          name: normalizedProfile.name,
          slug: normalizedProfile.slug || null,
          logo_url: normalizedProfile.logoUrl || null,
        });

      if (error) {
        if (error.code === "23505") {
          toast.error("Esse link amigável já está em uso por outro salão. Escolha outro nome.");
          throw error;
        }
        if (isMissingDbFeatureError(error)) {
          // Coluna slug ainda não criada no Supabase: salva sem slug para não travar o perfil
          const { error: fallbackError } = await supabase
            .from("barber_shops")
            .upsert({
              tenant_id: normalizedProfile.tenantId,
              name: normalizedProfile.name,
              logo_url: normalizedProfile.logoUrl || null,
            });
          if (fallbackError) throw fallbackError;
          if (normalizedProfile.slug) {
            toast.warning("Perfil salvo, mas rode a atualização SQL no Supabase para ativar o link amigável.");
          } else {
            toast.success("Perfil do salão atualizado no servidor!");
          }
        } else {
          throw error;
        }
      } else {
        toast.success("Perfil do salão atualizado no servidor!");
      }
    } catch (e) {
      console.error("Erro ao salvar perfil no Supabase:", e);
      toast.error("Erro ao salvar no servidor, atualizando localmente...");
    }
  }

  // Sempre salva localmente como fallback/sincronização
  if (!isServer) {
    window.localStorage.setItem(`mbg_profile_${normalizedProfile.tenantId}`, JSON.stringify(normalizedProfile));
    if (normalizedProfile.slug) {
      window.localStorage.setItem(`mbg_profile_${normalizedProfile.slug}`, JSON.stringify(normalizedProfile));
    }
    toast.success("Perfil do salão atualizado localmente!");
  }
};

// --- MASTER ADMIN ACTIONS ---
export const getAllBarberShops = async (): Promise<BarberShopProfile[]> => {
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from("barber_shops")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []).map((d: any) => ({
        tenantId: d.tenant_id,
        name: d.name,
        slug: d.slug || undefined,
        logoUrl: d.logo_url || undefined,
        createdAt: d.created_at,
        subscriptionPlan: d.subscription_plan || "mensal",
        subscriptionStatus: d.subscription_status || "expired",
        subscriptionExpiresAt: d.subscription_expires_at || undefined,
      }));
    } catch (e) {
      console.error("Erro ao buscar todos os salões:", e);
      return [];
    }
  }
  return [];
};

export const updateBarberShopSubscription = async (
  tenantId: string,
  plan: "mensal" | "trimestral" | "semestral" | "anual" | "master",
  status: "trial" | "active" | "expired",
  expiresAt: string | null
): Promise<boolean> => {
  if (isSupabaseConfigured) {
    try {
      const { error } = await supabase
        .from("barber_shops")
        .update({
          subscription_plan: plan,
          subscription_status: status,
          subscription_expires_at: expiresAt,
        })
        .eq("tenant_id", tenantId);
      if (error) throw error;
      toast.success("Assinatura do salão atualizada com sucesso!");
      return true;
    } catch (e) {
      console.error("Erro ao atualizar assinatura no Supabase:", e);
      toast.error("Erro ao salvar alterações no banco online.");
      return false;
    }
  }
  return false;
};

export const deleteBarberShop = async (tenantId: string): Promise<boolean> => {
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.rpc("delete_barber_shop_cascade", {
        target_tenant_id: tenantId,
      });
      if (error) throw error;
      toast.success("Salão e todos os dados associados foram excluídos com sucesso!");
      return true;
    } catch (e) {
      console.error("Erro ao excluir salão:", e);
      toast.error("Erro ao excluir salão no servidor.");
      return false;
    }
  }
  return false;
};

const sanitizeStorageKey = (value: string): string =>
  value.replace(/[^a-zA-Z0-9]/g, "_");

async function resolveUploadBlob(source: Blob | string): Promise<Blob> {
  if (source instanceof Blob) return source;
  const res = await fetch(source);
  return await res.blob();
}

async function uploadImageToStorage(
  source: Blob | string,
  buildPath: (ext: "png" | "webp") => string
): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const blob = await resolveUploadBlob(source);
    const isPng = blob.type === "image/png";
    const fileExt: "png" | "webp" = isPng ? "png" : "webp";
    const filePath = buildPath(fileExt);

    const { error } = await supabase.storage
      .from("clinic-logos")
      .upload(filePath, blob, {
        contentType: isPng ? "image/png" : "image/webp",
        cacheControl: "3600",
        upsert: true,
      });

    if (error) {
      console.warn("Upload no Supabase Storage falhou ou bucket 'clinic-logos' não existe:", error);
      return null;
    }

    const { data: publicUrlData } = supabase.storage
      .from("clinic-logos")
      .getPublicUrl(filePath);

    if (!publicUrlData?.publicUrl) return null;
    return `${publicUrlData.publicUrl}?v=${Date.now()}`;
  } catch (e) {
    console.error("Erro ao subir imagem no Supabase Storage:", e);
    return null;
  }
}

// Upload de logo direto para o Supabase Storage (bucket clinic-logos).
// Nome FIXO por clínica: cada novo upload sobrescreve o anterior (upsert), então
// o storage nunca acumula cópias — 1 objeto por clínica. A versão ?v= na URL
// força WhatsApp/navegador a buscar a foto nova em vez da em cache.
export const uploadLogoToSupabase = async (source: Blob | string, tenantId: string): Promise<string | null> => {
  const safeTenant = sanitizeStorageKey(tenantId);
  return uploadImageToStorage(source, (ext) => `logos/logo_${safeTenant}.${ext}`);
};

// Upload de avatar de atendente/profissional para o Supabase Storage (bucket clinic-logos).
// Nome FIXO por (tenantId, barberId) para sobrescrever em edições sem acumular arquivos.
export const uploadBarberAvatarToSupabase = async (
  source: Blob | string,
  tenantId: string,
  barberId: string
): Promise<string | null> => {
  const safeTenant = sanitizeStorageKey(tenantId);
  const safeBarber = sanitizeStorageKey(barberId);
  return uploadImageToStorage(source, (ext) => `avatars/avatar_${safeTenant}_${safeBarber}.${ext}`);
};

// Ícone do iOS (apple-touch-icon exige PNG): se o logo for do Supabase Storage
// (upload novo do admin, WebP), converte para PNG via weserv; caso contrário
// retorna null (o chamador decide o fallback). Nunca retorna o espelho antigo,
// senão o ícone instalado mostraria a foto anterior à troca.
export const getClinicPngMirror = async (profile: BarberShopProfile | null): Promise<string | null> => {
  if (!profile?.logoUrl?.includes(".supabase.co/storage")) return null;
  try {
    const u = new URL(profile.logoUrl);
    return `https://images.weserv.nl/?url=ssl:${u.host}${u.pathname}&w=512&output=png`;
  } catch (e) {
    return null;
  }
};


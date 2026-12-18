import { useState, useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BarberGoLogo } from "../components/ui/logo";
import { InstallAppButton } from "../components/InstallAppButton";
import {
  Scissors,
  DollarSign,
  Users,
  CalendarCheck,
  TrendingUp,
  LogOut,
  Trash2,
  Edit2,
  Plus,
  Check,
  X,
  Search,
  Sliders,
  Calendar,
  Layers,
  ChevronLeft,
  ChevronRight,
  TrendingDown,
  UserCheck,
  Clock,
  RotateCcw,
  Copy,
  Lock,
  KeyRound,
  RefreshCw,
  Store,
  Upload,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts";
import { toast } from "sonner";
import {
  getCurrentUser,
  setCurrentUser,
  logout,
  getAppointments,
  getClients,
  getServices,
  getDashboardStats,
  updateAppointmentStatus,
  addAppointment,
  isSlotAvailable,
  findClientConflict,
  resolveServicesDuration,
  sanitizeSlug,
  addService,
  updateService,
  deleteService,
  Service,
  Appointment,
  Client,
  getBarbers,
  addBarber,
  MAX_PROFESSIONALS,
  updateBarber,
  deleteBarber,
  Barber,
  normalizeCommissionRate,
  calculateBarberMonthlyPerformance,
  resetLocalDB,
  addClient,
  updateClient,
  deleteClient,
  checkSubscriptionStatus,
  activateSubscription,
  getTenantConfig,
  getBarberShopProfile,
  updateBarberShopProfile,
  uploadLogoToSupabase,
  uploadBarberAvatarToSupabase,
  type BarberShopProfile,
  type SubscriptionCheck,
  DEFAULT_WORK_HOURS,
} from "../lib/db";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { MasterAdminPanel } from "../components/MasterAdminPanel";

const weekdaysList = [
  { label: "Dom", value: 0 },
  { label: "Seg", value: 1 },
  { label: "Ter", value: 2 },
  { label: "Qua", value: 3 },
  { label: "Qui", value: 4 },
  { label: "Sex", value: 5 },
  { label: "Sáb", value: 6 }
];

const hourOptions = [
  "06:00", "06:30", "07:00", "07:30", "08:00", "08:30", "09:00", "09:30",
  "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30",
  "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "17:30",
  "18:00", "18:30", "19:00", "19:30", "20:00", "20:30", "21:00", "21:30",
  "22:00"
];

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/**
 * Redimensiona e comprime imagem no navegador para WebP leve (~10-40KB) antes de
 * enviar ao Supabase Storage, economizando armazenamento e banda do cliente.
 */
async function compressImageFile(file: File, maxSize = 400, quality = 0.8, square = false): Promise<Blob> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Por favor, selecione uma imagem válida.");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("A imagem deve ter no máximo 5MB.");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<Blob>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas context failed"));

        if (square) {
          const size = Math.min(img.width, img.height);
          const sx = Math.round((img.width - size) / 2);
          const sy = Math.round((img.height - size) / 2);
          canvas.width = maxSize;
          canvas.height = maxSize;
          ctx.drawImage(img, sx, sy, size, size, 0, 0, maxSize, maxSize);
        } else {
          let { width, height } = img;
          if (width > height) {
            if (width > maxSize) {
              height = Math.round((height * maxSize) / width);
              width = maxSize;
            }
          } else if (height > maxSize) {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
          canvas.width = width;
          canvas.height = height;
          ctx.drawImage(img, 0, 0, width, height);
        }

        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("Compression failed"))),
          "image/webp",
          quality
        );
      };
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function formatShortPhone(phone?: string): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return digits.slice(2);
  }
  return digits || phone;
}

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Painel do Salão - BellaDonna Studio GO" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminDashboard,
});

function AdminDashboard() {
  const navigate = useNavigate();
  const [session, setSession] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"dashboard" | "agenda" | "clientes" | "servicos" | "barbeiros" | "perfil" | "master">("dashboard");
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);

  // Subscription management state
  const [subCheck, setSubCheck] = useState<SubscriptionCheck | null>(null);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<"mensal" | "trimestral" | "semestral" | "anual">("mensal");

  const refreshSubscriptionStatus = () => {
    const check = checkSubscriptionStatus();
    setSubCheck(check);
  };

  const handleCopyPixKey = () => {
    try {
      navigator.clipboard.writeText("62993299120");
      toast.success("Chave Pix (Celular) copiada para a área de transferência!");
    } catch (e) {
      toast.error("Erro ao copiar. A chave é: 62993299120");
    }
  };

  // States for DB data
  const [stats, setStats] = useState<any>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [barbers, setBarbers] = useState<Barber[]>([]);

  // States for Salon Profile
  const [shopProfile, setShopProfile] = useState<BarberShopProfile | null>(null);
  const [shopName, setShopName] = useState("");
  const [shopSlug, setShopSlug] = useState("");
  const [shopLogoUrl, setShopLogoUrl] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Manual booking form state (Agenda)
  const [showManualAptForm, setShowManualAptForm] = useState(false);
  const [manualClientName, setManualClientName] = useState("");
  const [manualClientPhone, setManualClientPhone] = useState("");
  const [manualServiceIds, setManualServiceIds] = useState<string[]>([]);
  const [manualBarberId, setManualBarberId] = useState("");
  const [manualDate, setManualDate] = useState("");
  const [manualTime, setManualTime] = useState("");
  const [savingManualApt, setSavingManualApt] = useState(false);

  // Search filters & dashboard month selector
  const [clientSearch, setClientSearch] = useState("");
  const [agendaFilter, setAgendaFilter] = useState<"all" | "pending" | "completed" | "cancelled">("all");
  const [perfMonthOffset, setPerfMonthOffset] = useState(0);

  // Edit/Add service form state
  const [showServiceForm, setShowServiceForm] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [serviceName, setServiceName] = useState("");
  const [servicePrice, setServicePrice] = useState<number | string>("");
  const [serviceDuration, setServiceDuration] = useState<number | string>("");

  // Edit/Add barber form state
  const [showBarberForm, setShowBarberForm] = useState(false);
  const [editingBarber, setEditingBarber] = useState<Barber | null>(null);
  const [draftBarberId, setDraftBarberId] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [barberName, setBarberName] = useState("");
  const [barberAvatar, setBarberAvatar] = useState("");
  const [barberPhone, setBarberPhone] = useState("");
  const [barberCommissionRate, setBarberCommissionRate] = useState("100");
  const [barberWorkDays, setBarberWorkDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [barberStartTime, setBarberStartTime] = useState("08:00");
  const [barberEndTime, setBarberEndTime] = useState("19:00");
  const [barberWorkHours, setBarberWorkHours] = useState<string[]>(DEFAULT_WORK_HOURS);
  const [barberBlockedDates, setBarberBlockedDates] = useState("");

  const resolveAdminTenantEmail = async (): Promise<string> => {
    const localUser = getCurrentUser();
    if (isSupabaseConfigured) {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user?.email) return data.session.user.email;
    }
    return localUser?.email || "default";
  };

  // Edit/Add client form state
  const [showClientForm, setShowClientForm] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");

  // Load session and data
  useEffect(() => {
    const checkAuth = async () => {
      if (isSupabaseConfigured) {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          navigate({ to: "/login" });
          return;
        }
        // Save session locally to support getCurrentUser() and getCurrentTenantId()
        setCurrentUser({
          role: "admin",
          name: session.user?.user_metadata?.name || "Salão Administrador",
          email: session.user?.email || "",
        });
        setSession(session.user);
      } else {
        const user = getCurrentUser();
        if (!user || user.role !== "admin") {
          navigate({ to: "/login" });
          return;
        }
        setSession(user);
      }
      await loadAllData();

      // Check subscription status
      const check = checkSubscriptionStatus();
      setSubCheck(check);

      setMounted(true);
    };

    checkAuth();
  }, [navigate]);

  // Periodic silent background refresh for appointments and stats every 10 seconds
  useEffect(() => {
    if (mounted) {
      const interval = setInterval(() => {
        loadAllData(true);
        refreshSubscriptionStatus();
      }, 10000);
      return () => clearInterval(interval);
    }
  }, [mounted]);

  const loadAllData = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    try {
      const localUser = getCurrentUser();
      const tenantEmail = isSupabaseConfigured
        ? (await supabase.auth.getSession()).data.session?.user?.email || "default"
        : localUser?.email || "default";

      const [a, c, svcs, barbs, prof] = await Promise.all([
        getAppointments(),
        getClients(),
        getServices(),
        getBarbers(),
        getBarberShopProfile(tenantEmail),
      ]);
      const s = await getDashboardStats(a, c, barbs);

      setStats(s);
      setAppointments(a);
      setClients(c);
      setServices(svcs);
      setBarbers(barbs);
      if (prof) {
        setShopProfile(prof);
        if (!isSilent) {
          setShopName(prof.name);
          setShopSlug(prof.slug || "");
          setShopLogoUrl(prof.logoUrl || "");
        }
      }

      // Atualiza o status da assinatura na interface imediatamente
      refreshSubscriptionStatus();

      if (!isSilent) {
        toast.success("Dados atualizados com sucesso!");
      }
    } catch (e) {
      console.error("Erro ao carregar dados no admin:", e);
      if (!isSilent) toast.error("Erro ao sincronizar dados do servidor.");
    } finally {
      if (!isSilent) setLoading(false);
    }
  };

  const handleLogout = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    logout();
    navigate({ to: "/" });
  };

  const handleResetData = async () => {
    if (confirm("ATENÇÃO: Isso irá apagar TODOS os agendamentos (pendentes, finalizados e cancelados) e o faturamento acumulado. Os barbeiros, clientes cadastrados e serviços serão preservados. Deseja continuar?")) {
      await resetLocalDB();
      setTimeout(() => {
        window.location.reload();
      }, 800);
    }
  };

  // Appointment Actions
  const handleCompleteApt = async (id: string) => {
    setLoading(true);
    try {
      await updateAppointmentStatus(id, "completed");
      await loadAllData();
    } catch (e) {
      console.error(e);
      setLoading(false);
    }
  };

  const handleCancelApt = async (id: string) => {
    if (confirm("Deseja realmente cancelar este agendamento?")) {
      setLoading(true);
      try {
        await updateAppointmentStatus(id, "cancelled");
        await loadAllData();
      } catch (e) {
        console.error(e);
        setLoading(false);
      }
    }
  };

  // Service Actions
  const handleServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceName.trim() || !servicePrice || !serviceDuration) {
      toast.error("Por favor, preencha todos os campos do serviço.");
      return;
    }

    const priceNum = Number(servicePrice);
    const durationNum = Number(serviceDuration);

    if (isNaN(priceNum) || priceNum <= 0) {
      toast.error("O preço deve ser um número positivo.");
      return;
    }
    if (isNaN(durationNum) || durationNum <= 0) {
      toast.error("A duração deve ser um número positivo de minutos.");
      return;
    }

    setLoading(true);
    try {
      if (editingService) {
        await updateService({
          ...editingService,
          name: serviceName,
          price: priceNum,
          duration: durationNum,
        });
        setEditingService(null);
      } else {
        await addService({
          name: serviceName,
          price: priceNum,
          duration: durationNum,
        });
      }

      // Reset Form
      setServiceName("");
      setServicePrice("");
      setServiceDuration("");
      setShowServiceForm(false);
      await loadAllData();
    } catch (e) {
      console.error(e);
      setLoading(false);
    }
  };

  const handleEditServiceClick = (svc: Service) => {
    setEditingService(svc);
    setServiceName(svc.name);
    setServicePrice(svc.price);
    setServiceDuration(svc.duration);
    setShowServiceForm(true);
  };

  const handleDeleteServiceClick = async (id: string) => {
    if (confirm("Tem certeza que deseja excluir este serviço? Ele não aparecerá mais para agendamento.")) {
      setLoading(true);
      try {
        await deleteService(id);
        await loadAllData();
      } catch (e) {
        console.error(e);
        setLoading(false);
      }
    }
  };

  const handleBarberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!barberName.trim()) {
      toast.error("Por favor, preencha o nome da profissional.");
      return;
    }

    const defaultAvatar = "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&h=150&fit=crop&crop=face";
    const avatarUrl = barberAvatar.trim() || defaultAvatar;
    const cleanPhone = barberPhone.replace(/\D/g, "");

    const parsedBlocked = barberBlockedDates
      .split(",")
      .map((d) => d.trim())
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));

    // Check for conflicting appointments when editing an existing barber
    if (editingBarber) {
      const originalHours = editingBarber.workHours || DEFAULT_WORK_HOURS;
      const deselectedHours = originalHours.filter(h => !barberWorkHours.includes(h));

      if (deselectedHours.length > 0) {
        const todayStr = new Date().toISOString().split("T")[0];
        const conflictingApts = appointments.filter(apt =>
          apt.barberId === editingBarber.id &&
          apt.status !== "cancelled" &&
          apt.date >= todayStr &&
          deselectedHours.includes(apt.time)
        );

        if (conflictingApts.length > 0) {
          const aptDetails = conflictingApts.map(apt => {
            const formattedDate = new Date(apt.date + "T12:00:00").toLocaleDateString("pt-BR");
            return `- ${apt.clientName} no dia ${formattedDate} às ${apt.time}`;
          }).slice(0, 5).join("\n");

          const confirmMsg = `Atenção! Você está desativando horários que já possuem agendamentos ativos:\n\n${aptDetails}${conflictingApts.length > 5 ? `\n...e mais ${conflictingApts.length - 5} agendamento(s)` : ""}\n\nDeseja salvar as alterações mesmo assim? Lembre-se de avisar os clientes ou gerenciar os agendamentos na aba Agenda.`;

          if (!window.confirm(confirmMsg)) {
            return;
          }
        }
      }
    }

    setLoading(true);
    const commissionRate = normalizeCommissionRate(barberCommissionRate);
    try {
      if (editingBarber) {
        await updateBarber({
          ...editingBarber,
          name: barberName,
          avatar: avatarUrl,
          phone: cleanPhone || undefined,
          commissionRate,
          workDays: barberWorkDays,
          startTime: barberStartTime,
          endTime: barberEndTime,
          blockedDates: parsedBlocked,
          workHours: barberWorkHours,
        });
        setEditingBarber(null);
      } else {
        if (barbers.length >= MAX_PROFESSIONALS) {
          toast.error(`Limite máximo de ${MAX_PROFESSIONALS} profissionais atingido! Se precisar de mais, entre em contato com o suporte.`);
          setLoading(false);
          return;
        }
        await addBarber({
          id: draftBarberId || undefined,
          name: barberName,
          avatar: avatarUrl,
          phone: cleanPhone || undefined,
          commissionRate,
          workDays: barberWorkDays,
          startTime: barberStartTime,
          endTime: barberEndTime,
          blockedDates: parsedBlocked,
          workHours: barberWorkHours,
        });
      }

      setDraftBarberId(null);
      setBarberName("");
      setBarberAvatar("");
      setBarberPhone("");
      setBarberCommissionRate("100");
      setBarberWorkDays([1, 2, 3, 4, 5, 6]);
      setBarberStartTime("06:00");
      setBarberEndTime("22:00");
      setBarberWorkHours(DEFAULT_WORK_HOURS);
      setBarberBlockedDates("");
      setShowBarberForm(false);
      await loadAllData();
    } catch (e) {
      console.error(e);
      setLoading(false);
    }
  };

  const handleEditBarberClick = (barber: Barber) => {
    setEditingBarber(barber);
    setDraftBarberId(null);
    setBarberName(barber.name);
    setBarberAvatar(barber.avatar);
    setBarberPhone(barber.phone || "");
    setBarberCommissionRate(String(normalizeCommissionRate(barber.commissionRate)));
    setBarberWorkDays(barber.workDays || [1, 2, 3, 4, 5, 6]);
    setBarberStartTime(barber.startTime || "06:00");
    setBarberEndTime(barber.endTime || "22:00");
    setBarberWorkHours(barber.workHours || DEFAULT_WORK_HOURS);
    setBarberBlockedDates((barber.blockedDates || []).join(", "));
    setShowBarberForm(true);
  };

  const handleDeleteBarberClick = async (id: string) => {
    if (confirm("Tem certeza que deseja remover esta profissional?")) {
      setLoading(true);
      try {
        await deleteBarber(id);
        await loadAllData();
      } catch (e) {
        console.error(e);
        setLoading(false);
      }
    }
  };

  // Client Actions
  const handleClientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !clientPhone.trim()) {
      toast.error("Por favor, preencha o nome e o celular do cliente.");
      return;
    }

    const cleanPhone = clientPhone.replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      toast.error("Por favor, preencha um número de celular válido com DDD.");
      return;
    }

    setLoading(true);
    try {
      if (editingClient) {
        await updateClient({
          ...editingClient,
          name: clientName,
          phone: cleanPhone,
          email: clientEmail.trim() || undefined,
        });
        setEditingClient(null);
      } else {
        await addClient(clientName, cleanPhone, clientEmail.trim() || undefined);
      }

      // Reset Form
      setClientName("");
      setClientPhone("");
      setClientEmail("");
      setShowClientForm(false);
      await loadAllData();
    } catch (e) {
      console.error(e);
      setLoading(false);
    }
  };

  const handleEditClientClick = (cli: Client) => {
    setEditingClient(cli);
    setClientName(cli.name);
    setClientPhone(cli.phone);
    setClientEmail(cli.email || "");
    setShowClientForm(true);
  };

  const handleDeleteClientClick = async (id: string) => {
    if (confirm("Tem certeza que deseja excluir este cliente do cadastro?")) {
      setLoading(true);
      try {
        await deleteClient(id);
        await loadAllData();
      } catch (e) {
        console.error(e);
        setLoading(false);
      }
    }
  };

  const handleToggleServiceActive = async (svc: Service) => {
    setLoading(true);
    try {
      const updated = { ...svc, isActive: svc.isActive === false ? true : false };
      await updateService(updated);
      await loadAllData();
    } catch (e) {
      console.error(e);
      setLoading(false);
    }
  };

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(price);
  };

  const getClientReminderLink = (apt: Appointment) => {
    let rawPhone = apt.clientPhone;
    let cleanPhone = rawPhone.replace(/\D/g, "");

    if (cleanPhone.length >= 10 && cleanPhone.length <= 11 && !cleanPhone.startsWith("55")) {
      cleanPhone = "55" + cleanPhone;
    }

    const shopDisplayName = (shopName || "BellaDonna Studio GO").toUpperCase();
    const dateStr = new Date(apt.date + "T12:00:00").toLocaleDateString("pt-BR");
    const message = `Olá, ${apt.clientName}! Passando para lembrar do seu agendamento no *${shopDisplayName}*:\n\n` +
      `💇 *Serviço:* ${apt.serviceName}\n` +
      `📅 *Data:* ${dateStr}\n` +
      `⏰ *Horário:* ${apt.time}\n` +
      `💈 *Profissional:* ${apt.barberName}\n\n` +
      `Confirmado? Te esperamos lá!`;

    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
  };

  const formatDuration = (mins: number) => {
    if (mins >= 60) {
      const hrs = Math.floor(mins / 60);
      const rem = mins % 60;
      return `${String(hrs).padStart(2, "0")}:${String(rem).padStart(2, "0")} h`;
    }
    return `${mins} min`;
  };

  const handleManualAptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = manualClientPhone.replace(/\D/g, "");
    if (!manualClientName.trim() || cleanPhone.length < 10) {
      toast.error("Preencha o nome e o celular do cliente (com DDD).");
      return;
    }
    const selectedManualSvcs = services.filter((s) => manualServiceIds.includes(s.id));
    const barb = barbers.find((b) => b.id === manualBarberId);
    if (selectedManualSvcs.length === 0 || !barb || !manualDate || !manualTime) {
      toast.error("Selecione pelo menos 1 serviço, profissional, data e horário.");
      return;
    }
    const totalPrice = selectedManualSvcs.reduce((acc, s) => acc + s.price, 0);
    const totalDuration = selectedManualSvcs.reduce((acc, s) => acc + s.duration, 0);
    setSavingManualApt(true);
    try {
      await addAppointment(
        {
          clientId: `c_${cleanPhone}`,
          clientName: manualClientName.trim(),
          clientPhone: cleanPhone,
          serviceId: selectedManualSvcs.map((s) => s.id).join(","),
          serviceName: selectedManualSvcs.map((s) => s.name).join(" + "),
          price: totalPrice,
          barberId: barb.id,
          barberName: barb.name,
          date: manualDate,
          time: manualTime,
        },
        totalDuration
      );
      setShowManualAptForm(false);
      setManualClientName("");
      setManualClientPhone("");
      setManualServiceIds([]);
      setManualTime("");
      await loadAllData();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao criar agendamento manual.");
    } finally {
      setSavingManualApt(false);
    }
  };

  // Filters for client list
  const filteredClients = clients.filter(
    (c) =>
      c.name.toLowerCase().includes(clientSearch.toLowerCase()) ||
      c.phone.includes(clientSearch)
  );

  // Filters for agenda list
  const getLocalTodayStr = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };
  const todayStr = mounted ? getLocalTodayStr() : "";
  const filteredAppointments = appointments
    .filter((apt) => {
      if (agendaFilter === "all") return true;
      return apt.status === agendaFilter;
    })
    .sort((a, b) => {
      if (agendaFilter === "pending") {
        // Agendados: ordem cronológica crescente (mais próximo/antigo primeiro)
        const dateCompare = a.date.localeCompare(b.date);
        if (dateCompare !== 0) return dateCompare;
        return a.time.localeCompare(b.time);
      } else if (agendaFilter === "completed" || agendaFilter === "cancelled") {
        // Realizados ou Cancelados: ordem cronológica decrescente (mais recente primeiro)
        const dateCompare = b.date.localeCompare(a.date);
        if (dateCompare !== 0) return dateCompare;
        return b.time.localeCompare(a.time);
      } else {
        // Todos: agrupa por status (pendente > realizado > cancelado) e ordena internamente
        const getStatusPriority = (status: string) => {
          if (status === "pending") return 1;
          if (status === "completed") return 2;
          if (status === "cancelled") return 3;
          return 4;
        };

        const priorityA = getStatusPriority(a.status);
        const priorityB = getStatusPriority(b.status);

        if (priorityA !== priorityB) {
          return priorityA - priorityB;
        }

        if (a.status === "pending") {
          // Dentro dos pendentes: crescente (mais próximo primeiro)
          const dateCompare = a.date.localeCompare(b.date);
          if (dateCompare !== 0) return dateCompare;
          return a.time.localeCompare(b.time);
        } else {
          // Dentro dos realizados/cancelados: decrescente (mais recente primeiro)
          const dateCompare = b.date.localeCompare(a.date);
          if (dateCompare !== 0) return dateCompare;
          return b.time.localeCompare(a.time);
        }
      }
    });

  // Today's appointments only
  const todaysAppointments = appointments.filter(
    (apt) => apt.date === todayStr && apt.status === "pending"
  );

  // Total pending appointments
  const totalPendingAppointments = appointments.filter(
    (apt) => apt.status === "pending"
  );

  if (!session || !stats) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center text-white">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500" />
      </div>
    );
  }

  if (subCheck?.status === "expired") {
    const planType = !subCheck?.plan || (subCheck.plan as string) === "gratuito" ? "gratuito" :
      subCheck.plan === "mensal" ? "mensal" :
        subCheck.plan === "trimestral" ? "trimestral" :
          subCheck.plan === "semestral" ? "semestral" :
            subCheck.plan === "anual" ? "anual" :
              subCheck.plan;

    return (
      <div className="min-h-screen bg-zinc-950 text-white antialiased flex flex-col justify-between relative">
        {/* Top Header */}
        <header className="border-b border-zinc-900 bg-zinc-950 sticky top-0 z-40 pt-[calc(28px+env(safe-area-inset-top,0px))] sm:pt-4 pb-3">
          <div className="mx-auto max-w-7xl flex items-center justify-between px-4 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <BarberGoLogo className="w-10 h-10 shrink-0 animate-pulse" />
              <div className="min-w-0">
                <span className="text-base font-extrabold tracking-tight block truncate">BellaDonna Studio <span className="text-amber-500">GO</span></span>
                <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider block truncate">Conta Inativa</span>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-4 shrink-0">
              <button
                onClick={handleLogout}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-red-400 px-3 sm:px-4 py-2 text-xs font-bold border border-zinc-800 transition-colors cursor-pointer"
                title="Sair"
              >
                <LogOut className="h-4 w-4 shrink-0" /> <span className="hidden sm:inline">Sair</span>
              </button>
            </div>
          </div>
        </header>

        {/* Block Body */}
        <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-8 flex flex-col justify-center">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-amber-500/10 text-amber-500 border border-amber-500/20 mb-4 animate-bounce">
              <Lock className="h-8 w-8" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white animate-fade-in font-black uppercase">
              Plano Encerrado
            </h1>
            <p className="text-zinc-300 text-sm mt-3 leading-relaxed max-w-md mx-auto font-medium">
              Seu plano <span className="font-extrabold text-amber-500 uppercase">{planType}</span> encerrou, entre em contato com o ADM do aplicativo e regularise um novo plano.
            </p>
            <div className="mt-6">
              <a
                href={`https://wa.me/5562993299120?text=${encodeURIComponent(
                  `Olá Gleidmir! Meu plano *${planType?.toUpperCase()}* no BellaDonna Studio GO encerrou e gostaria de regularizar meu acesso.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-8 py-3.5 text-xs font-black transition-all shadow-lg shadow-emerald-600/15 cursor-pointer active:scale-95 uppercase tracking-wider"
              >
                <WhatsAppIcon className="h-4 w-4 fill-current shrink-0" /> Falar com o ADM (62) 99329-9120
              </a>
            </div>
          </div>

          <SubscriptionSection
            selectedPlan={selectedPlan}
            setSelectedPlan={setSelectedPlan}
            handleCopyPixKey={handleCopyPixKey}
            shopName={shopName}
          />
        </main>

        {/* Footer */}
        <footer className="py-4 text-center text-[10px] text-zinc-600 border-t border-zinc-900 bg-zinc-950">
          Painel de Gerenciamento BellaDonna Studio GO — Todos os direitos reservados.
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white antialiased flex flex-col justify-between relative">
      {/* Loading Overlay */}
      {loading && (
        <div className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[1px] flex items-center justify-center z-50">
          <div className="bg-zinc-900 ring-1 ring-zinc-800 rounded-2xl p-4 flex items-center gap-3 shadow-2xl">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-amber-500" />
            <span className="text-xs text-zinc-300 font-semibold">Atualizando...</span>
          </div>
        </div>
      )}

      {/* Top Header */}
      <header className="border-b border-zinc-900 bg-zinc-950 sticky top-0 z-40 pt-[calc(28px+env(safe-area-inset-top,0px))] sm:pt-4 pb-3">
        <div className="mx-auto max-w-7xl flex items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <BarberGoLogo className="w-10 h-10 shrink-0 animate-pulse" />
            <div className="min-w-0">
              <span className="text-base font-extrabold tracking-tight block truncate">BellaDonna Studio <span className="text-amber-500">GO</span></span>
              <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider block truncate">Painel do Salão</span>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <div className="hidden md:flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 ring-1 ring-emerald-500/30">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-semibold text-emerald-300">Caixa Aberto</span>
            </div>
            <button
              onClick={() => loadAllData(false)}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-950/40 border border-indigo-500/50 hover:bg-indigo-600 hover:border-indigo-400 text-indigo-400 hover:text-white px-3 sm:px-4 py-2 text-xs font-black transition-all cursor-pointer shadow-lg shadow-indigo-500/5 hover:shadow-indigo-500/20 active:scale-95 disabled:opacity-50"
              title="Atualizar Dados"
            >
              <RefreshCw className={`h-4 w-4 shrink-0 ${loading ? 'animate-spin' : ''}`} /> <span className="hidden sm:inline">Atualizar</span>
            </button>
            <button
              onClick={handleResetData}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white px-3 sm:px-4 py-2 text-xs font-bold border border-red-500/20 hover:border-transparent transition-all cursor-pointer"
              title="Resetar Banco de Dados Local"
            >
              <RotateCcw className="h-4 w-4 shrink-0" /> <span className="hidden sm:inline">Resetar Dados</span>
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-950/30 border border-red-500/50 hover:bg-red-650 hover:border-red-500 text-red-400 hover:text-white px-3 sm:px-4 py-2 text-xs font-black transition-all cursor-pointer shadow-lg shadow-red-500/5 hover:shadow-red-500/20 active:scale-95"
              title="Sair"
            >
              <LogOut className="h-4 w-4 shrink-0" /> <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      {/* Banner de Status de Assinatura */}
      {subCheck && (subCheck.status === "trial" || subCheck.status === "active") && (
        <div className={`border-b py-2.5 px-4 text-center animate-in slide-in-from-top duration-300 ${subCheck.status === "trial"
            ? "bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-amber-500/20 border-amber-500/30"
            : "bg-gradient-to-r from-emerald-500/20 via-emerald-500/10 to-emerald-500/20 border-emerald-500/30"
          }`}>
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-center gap-2.5 text-xs">
            <span className={`font-semibold ${subCheck.status === "trial" ? "text-amber-300" : "text-emerald-300"}`}>
              {subCheck.status === "trial" ? (
                `Você está no período de teste grátis (restam ${subCheck.daysLeft} ${subCheck.daysLeft === 1 ? 'dia' : 'dias'}).`
              ) : subCheck.plan === "master" ? (
                "Seu plano é VIP / Vitalício (Acesso permanente)."
              ) : (
                `Seu plano é ${subCheck.plan ? subCheck.plan.charAt(0).toUpperCase() + subCheck.plan.slice(1) : ''} (restam ${subCheck.daysLeft} ${subCheck.daysLeft === 1 ? 'dia' : 'dias'}).`
              )}
            </span>
            {subCheck.status === "trial" && (
              <button
                onClick={() => setShowSubscriptionModal(true)}
                className="rounded-full bg-amber-500 text-zinc-950 px-4 py-1 font-extrabold text-[10px] hover:bg-amber-400 hover:scale-105 active:scale-95 transition-all cursor-pointer shadow-md shadow-amber-500/15"
              >
                Assinar um Plano
              </button>
            )}
            {subCheck.status === "active" && subCheck.plan !== "master" && (
              <button
                onClick={() => setShowSubscriptionModal(true)}
                className="rounded-full bg-emerald-500 text-zinc-950 px-4 py-1 font-extrabold text-[10px] hover:bg-emerald-400 hover:scale-105 active:scale-95 transition-all cursor-pointer shadow-md shadow-emerald-500/15"
              >
                Renovar / Alterar Plano
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Container */}
      <div className="flex-1 mx-auto w-full max-w-7xl px-6 py-6 grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* Navigation Sidebar */}
        <aside className="lg:col-span-1 space-y-2">
          {[
            { id: "dashboard" as const, label: "Dashboard", icon: Sliders },
            { id: "agenda" as const, label: "Agenda / Agendamentos", icon: Calendar, badge: totalPendingAppointments.length },
            { id: "clientes" as const, label: "Clientes Cadastrados", icon: Users },
            { id: "servicos" as const, label: "Gerenciar Serviços", icon: Layers },
            { id: "barbeiros" as const, label: "Gerenciar Profissionais", icon: Scissors },
            { id: "perfil" as const, label: "Meu Salão", icon: Store },
            ...(session?.email === "gleidmircristino@hotmail.com"
              ? [{ id: "master" as const, label: "Adm Master", icon: UserCheck }]
              : []),
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full flex items-center justify-between rounded-xl px-4 py-3 text-xs font-bold transition-all border ${activeTab === tab.id
                  ? "bg-gold-gradient text-zinc-950 border-transparent shadow-lg glow-gold-sm font-black"
                  : "bg-zinc-900/40 text-zinc-400 border-pink-500/15 shadow-[0_0_10px_rgba(244,114,182,0.06)] hover:text-white hover:bg-zinc-800/60 hover:border-pink-500/30 hover:shadow-[0_0_12px_rgba(244,114,182,0.12)]"
                }`}
            >
              <div className="flex items-center gap-2.5">
                <tab.icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </div>
              {tab.badge && tab.badge > 0 ? (
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${activeTab === tab.id ? "bg-zinc-950 text-amber-500" : "bg-amber-500/20 text-amber-400"
                  }`}>
                  {tab.badge}
                </span>
              ) : null}
            </button>
          ))}
        </aside>

        {/* Content Section */}
        <main className="lg:col-span-4 space-y-6">

          {/* TAB 1: DASHBOARD */}
          {activeTab === "dashboard" && (
            <div className="space-y-6">

              {/* Link de Agendamento Card */}
              <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-zinc-900 border border-amber-500/20 rounded-2xl p-5 flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="space-y-1 text-left">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-500">Seu Link de Agendamento Online</h3>
                  <p className="text-xs text-zinc-300">
                    Compartilhe este link com seus clientes nas redes sociais ou WhatsApp para que eles agendem sozinhos:
                  </p>
                  <p className="text-[11px] font-mono text-zinc-300 mt-1 select-all break-all">
                    {typeof window !== "undefined" ? `${window.location.origin}/client?t=${encodeURIComponent(shopProfile?.slug || session?.email || "default")}` : ""}
                  </p>
                </div>
                <div className="flex gap-2 w-full md:w-auto shrink-0">
                  <button
                    onClick={() => {
                      const shareKey = shopProfile?.slug || session?.email || "default";
                      const url = `${window.location.origin}/client?t=${encodeURIComponent(shareKey)}`;
                      navigator.clipboard.writeText(url);
                      toast.success("Link de agendamento copiado com sucesso!");
                    }}
                    className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 px-4 py-2.5 text-xs font-bold transition-all shadow shadow-amber-500/10 cursor-pointer active:scale-95"
                  >
                    <Copy className="h-4 w-4" /> Copiar Link
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      shopName
                        ? `Olá! Agende seu horário no salão ${shopName} online pelo link: ${typeof window !== "undefined" ? window.location.origin : ""}/client?t=${encodeURIComponent(shopProfile?.slug || session?.email || "default")}`
                        : `Olá! Agende seu horário no nosso salão online pelo link: ${typeof window !== "undefined" ? window.location.origin : ""}/client?t=${encodeURIComponent(shopProfile?.slug || session?.email || "default")}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-green-600 hover:bg-green-500 text-white px-4 py-2.5 text-xs font-bold transition-all shadow shadow-green-500/10 cursor-pointer active:scale-95"
                  >
                    <WhatsAppIcon className="h-4 w-4 shrink-0" /> Divulgar
                  </a>
                </div>
              </div>

              {/* KPIs Row */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {[
                  { label: "Faturamento Hoje", value: formatPrice(stats.dailyEarnings), icon: DollarSign, trend: "Diário", color: "text-emerald-400" },
                  { label: "Faturamento Semanal", value: formatPrice(stats.weeklyEarnings), icon: TrendingUp, trend: "Últimos 7 dias", color: "text-amber-400" },
                  { label: "Faturamento Mensal", value: formatPrice(stats.monthlyEarnings), icon: DollarSign, trend: "Mês Corrente", color: "text-sky-400" },
                  { label: "Faturamento Anual", value: formatPrice(stats.yearlyEarnings), icon: TrendingUp, trend: "Ano Corrente", color: "text-indigo-400" },
                  { label: "Clientes Cadastrados", value: stats.registeredClients, icon: Users, trend: "Total histórico", color: "text-purple-400" },
                  { label: "Serviços Realizados", value: stats.completedServices, icon: CalendarCheck, trend: "Finalizados", color: "text-pink-400" },
                ].map((kpi) => (
                  <div key={kpi.label} className="glass-card rounded-2xl p-5 hover:scale-[1.02] hover:glow-gold-sm transition-all duration-300 flex flex-col justify-between">
                    <div className="flex justify-between items-start">
                      <span className="text-[10px] font-bold text-zinc-300 uppercase tracking-wider">{kpi.label}</span>
                      <kpi.icon className={`h-4 w-4 ${kpi.color}`} />
                    </div>
                    <div className="mt-4">
                      <p className="text-xl font-extrabold text-white tracking-tight">{kpi.value}</p>
                      <p className="text-[9px] text-zinc-400 font-semibold mt-1 uppercase">{kpi.trend}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Charts Grid */}
              {mounted && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 min-w-0 overflow-hidden">

                  {/* Revenue History Chart */}
                  <div className="glass-card rounded-2xl p-5 min-w-0 overflow-hidden hover:glow-emerald-sm transition-all duration-300">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-4">Evolução do Faturamento (Histórico 12 Meses)</h3>
                    <div className="h-64 min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={stats.monthlyHistory} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                          <defs>
                            <linearGradient id="colorFaturamento" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.2} />
                              <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                          <XAxis dataKey="name" stroke="#71717a" fontSize={10} tickLine={false} />
                          <YAxis stroke="#71717a" fontSize={10} tickLine={false} axisLine={false} />
                          <Tooltip
                            contentStyle={{ backgroundColor: "#18181b", borderColor: "#27272a", borderRadius: "12px", fontSize: "11px" }}
                            labelClassName="font-bold text-white"
                          />
                          <Area type="monotone" dataKey="faturamento" stroke="#f59e0b" strokeWidth={2} fillOpacity={1} fill="url(#colorFaturamento)" name="Faturamento (R$)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Barber Performance Chart (Monthly Closing: Bruto vs Líquido) */}
                  {(() => {
                    const nowRef = new Date();
                    const targetMonth = new Date(nowRef.getFullYear(), nowRef.getMonth() + perfMonthOffset, 1);
                    const monthlyPerf = calculateBarberMonthlyPerformance(
                      appointments,
                      barbers,
                      targetMonth.getFullYear(),
                      targetMonth.getMonth()
                    );
                    return (
                      <div className="glass-card rounded-2xl p-5 min-w-0 overflow-hidden hover:glow-gold-sm transition-all duration-300 flex flex-col justify-between gap-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                              Desempenho por Profissional (Bruto vs Líquido)
                            </h3>
                            <p className="text-[10px] text-zinc-400 mt-0.5">
                              Fechamento: <span className="text-amber-400 font-semibold">{monthlyPerf.periodLabel}</span>
                            </p>
                          </div>
                          <div className="flex items-center gap-1 rounded-xl bg-zinc-950 border border-zinc-800 px-1.5 py-1">
                            <button
                              type="button"
                              onClick={() => setPerfMonthOffset((p) => p - 1)}
                              className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors cursor-pointer"
                              title="Mês anterior"
                              aria-label="Mês anterior"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                            </button>
                            <span className="text-[10px] font-bold text-white px-1.5 min-w-[68px] text-center">
                              {monthlyPerf.shortMonthLabel}
                            </span>
                            <button
                              type="button"
                              disabled={perfMonthOffset >= 0}
                              onClick={() => setPerfMonthOffset((p) => Math.min(0, p + 1))}
                              className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                              title="Próximo mês"
                              aria-label="Próximo mês"
                            >
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 text-[10px] font-bold">
                          <span className="inline-flex items-center gap-1.5 text-amber-400">
                            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500 inline-block" />
                            Bruto (Produzido)
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-emerald-400">
                            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500 inline-block" />
                            Líquido (A Receber)
                          </span>
                        </div>

                        <div className="h-56 min-w-0 overflow-hidden">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={monthlyPerf.items} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                              <XAxis dataKey="name" stroke="#71717a" fontSize={9} tickLine={false} interval={0} />
                              <YAxis stroke="#71717a" fontSize={10} tickLine={false} axisLine={false} />
                              <Tooltip
                                content={({ active, payload }) => {
                                  if (!active || !payload || payload.length === 0) return null;
                                  const item = payload[0].payload;
                                  return (
                                    <div className="rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-[11px] shadow-xl space-y-1">
                                      <p className="font-extrabold text-white">
                                        {item.name} <span className="text-pink-400">({item.commissionRate}%)</span>
                                      </p>
                                      <p className="text-amber-400 font-semibold">
                                        Bruto produzido: {formatPrice(item.bruto)}
                                      </p>
                                      <p className="text-emerald-400 font-bold">
                                        Líquido a receber: {formatPrice(item.liquido)}
                                      </p>
                                      <p className="text-zinc-400">
                                        Fica no salão: {formatPrice(item.salao)} • {item.atendimentos} atend.
                                      </p>
                                    </div>
                                  );
                                }}
                              />
                              <Bar dataKey="bruto" fill="#f59e0b" radius={[4, 4, 0, 0]} name="Bruto (Produzido)" />
                              <Bar dataKey="liquido" fill="#10b981" radius={[4, 4, 0, 0]} name="Líquido (A Receber)" />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>

                        {/* Resumo numérico do mês por profissional */}
                        <div className="border-t border-zinc-800/80 pt-3 space-y-2">
                          <div className="grid grid-cols-3 gap-2 text-center bg-zinc-950/60 rounded-xl p-2.5 border border-zinc-800/60">
                            <div>
                              <span className="text-[9px] uppercase font-bold text-zinc-400 block">Bruto Mês</span>
                              <span className="text-xs font-extrabold text-amber-400">{formatPrice(monthlyPerf.totalBruto)}</span>
                            </div>
                            <div>
                              <span className="text-[9px] uppercase font-bold text-zinc-400 block">Pagar Equipe</span>
                              <span className="text-xs font-extrabold text-emerald-400">{formatPrice(monthlyPerf.totalLiquido)}</span>
                            </div>
                            <div>
                              <span className="text-[9px] uppercase font-bold text-zinc-400 block">Fica Salão</span>
                              <span className="text-xs font-extrabold text-pink-400">{formatPrice(monthlyPerf.totalSalao)}</span>
                            </div>
                          </div>

                          <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                            {monthlyPerf.items.map((item) => (
                              <div
                                key={item.name}
                                className="flex items-center justify-between text-[11px] bg-zinc-950/40 rounded-lg px-2.5 py-1.5 border border-zinc-900"
                              >
                                <span className="font-bold text-white truncate">
                                  {item.name} <span className="text-zinc-400 font-semibold">({item.commissionRate}%)</span>
                                </span>
                                <span className="shrink-0 font-mono text-[10px]">
                                  <span className="text-amber-400">{formatPrice(item.bruto)}</span>
                                  <span className="text-zinc-600 mx-1">→</span>
                                  <span className="text-emerald-400 font-bold">{formatPrice(item.liquido)}</span>
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                </div>
              )}

              {/* Service Popularity Grid */}
              <div className="glass-card rounded-2xl p-5 hover:glow-emerald-sm transition-all duration-300">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-4">Serviços Mais Procurados (Top 5)</h3>
                <div className="space-y-3">
                  {stats.servicePopularity.map((svc: any, idx: number) => {
                    const maxVal = stats.servicePopularity[0]?.valor || 1;
                    const pct = (svc.valor / maxVal) * 100;
                    return (
                      <div key={svc.name} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold">
                          <span className="text-white">{idx + 1}. {svc.name}</span>
                          <span className="text-amber-400">{svc.valor} atendimentos</span>
                        </div>
                        <div className="h-2 rounded-full bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  {stats.servicePopularity.length === 0 && (
                    <p className="text-center text-xs text-zinc-600">Nenhum atendimento realizado ainda.</p>
                  )}
                </div>
              </div>

            </div>
          )}

          {/* TAB 2: AGENDA / APPOINTMENTS */}
          {activeTab === "agenda" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 glass-card rounded-2xl p-4">
                <div>
                  <h2 className="text-sm font-bold text-zinc-100 uppercase tracking-wider">Agenda e Atendimentos</h2>
                  <p className="text-[11px] text-zinc-300 mt-0.5">Gerencie os atendimentos agendados ou lance um encaixe manual.</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Filter Selector */}
                  <div className="flex gap-1.5 rounded-lg bg-zinc-950 p-1 ring-1 ring-zinc-800">
                    {[
                      { id: "all" as const, label: "Todos" },
                      { id: "pending" as const, label: "Agendados" },
                      { id: "completed" as const, label: "Realizados" },
                      { id: "cancelled" as const, label: "Cancelados" },
                    ].map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setAgendaFilter(f.id)}
                        className={`rounded px-2.5 py-1.5 text-[10px] font-black transition-all ${agendaFilter === f.id ? "bg-gold-gradient text-zinc-950 font-bold shadow-md glow-gold-sm" : "text-zinc-400 hover:text-white"
                          }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  {!showManualAptForm && (
                    <button
                      type="button"
                      onClick={() => {
                        const activeSvcs = services.filter((s) => s.isActive !== false);
                        setManualServiceIds(activeSvcs[0]?.id ? [activeSvcs[0].id] : []);
                        setManualBarberId(barbers[0]?.id || "");
                        setManualDate(todayStr || getLocalTodayStr());
                        setManualTime("");
                        setShowManualAptForm(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white px-3.5 py-2 text-xs font-bold transition-all shadow shadow-pink-500/10 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" /> Novo Agendamento
                    </button>
                  )}
                </div>
              </div>

              {/* Manual Booking Form */}
              {showManualAptForm && (
                <form
                  onSubmit={handleManualAptSubmit}
                  className="glass-card border border-pink-500/20 shadow-lg shadow-pink-500/5 rounded-2xl p-5 space-y-4 animate-in fade-in slide-in-from-top-3 duration-200"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-pink-400 flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      Novo Agendamento Manual (Encaixe)
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowManualAptForm(false)}
                      className="p-1.5 rounded-lg bg-zinc-950 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {clients.length > 0 && (
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Cliente já cadastrado (Opcional)</label>
                      <select
                        value=""
                        onChange={(e) => {
                          const c = clients.find((item) => item.id === e.target.value);
                          if (c) {
                            setManualClientName(c.name);
                            setManualClientPhone(c.phone);
                          }
                        }}
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-3.5 py-2.5 text-xs text-zinc-200 ring-1 ring-zinc-800 focus:ring-pink-400 focus:outline-none"
                      >
                        <option value="">Selecionar cliente existente ou preencher abaixo...</option>
                        {clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.phone})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Nome do Cliente</label>
                      <input
                        type="text"
                        required
                        value={manualClientName}
                        onChange={(e) => setManualClientName(e.target.value)}
                        placeholder="Ex: Maria Clara"
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-4 py-3 text-xs text-pink-300 placeholder:text-zinc-600 ring-2 ring-pink-500/50 focus:ring-pink-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">WhatsApp (com DDD)</label>
                      <input
                        type="tel"
                        required
                        value={manualClientPhone}
                        onChange={(e) => setManualClientPhone(e.target.value.replace(/\D/g, ""))}
                        placeholder="Ex: 62999998888"
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-4 py-3 text-xs text-pink-300 placeholder:text-zinc-600 ring-2 ring-pink-500/50 focus:ring-pink-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">
                        Serviços (selecione 1 ou mais)
                      </label>
                      {manualServiceIds.length > 0 && (() => {
                        const sel = services.filter((s) => manualServiceIds.includes(s.id));
                        const totalVal = sel.reduce((a, s) => a + s.price, 0);
                        const totalDur = sel.reduce((a, s) => a + s.duration, 0);
                        return (
                          <span className="text-[10px] font-bold text-amber-400">
                            {sel.length} selecionado(s) • {totalDur}min • {formatPrice(totalVal)}
                          </span>
                        );
                      })()}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {services.filter((s) => s.isActive !== false).map((s) => {
                        const active = manualServiceIds.includes(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setManualTime("");
                              setManualServiceIds((prev) =>
                                prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                              );
                            }}
                            className={`px-3 py-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${active
                                ? "bg-pink-600 text-white border-pink-500 shadow"
                                : "bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-pink-500/40"
                              }`}
                          >
                            {s.name} ({formatPrice(s.price)} • {s.duration}min)
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Profissional</label>
                      <select
                        required
                        value={manualBarberId}
                        onChange={(e) => {
                          setManualBarberId(e.target.value);
                          setManualTime("");
                        }}
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-3 py-3 text-xs text-white ring-2 ring-pink-500/50 focus:ring-pink-400 focus:outline-none"
                      >
                        {barbers.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Data</label>
                      <input
                        type="date"
                        required
                        value={manualDate}
                        onChange={(e) => {
                          setManualDate(e.target.value);
                          setManualTime("");
                        }}
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-3 py-3 text-xs text-white ring-2 ring-pink-500/50 focus:ring-pink-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Horário</label>
                      <select
                        required
                        value={manualTime}
                        onChange={(e) => setManualTime(e.target.value)}
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-3 py-3 text-xs text-white ring-2 ring-pink-500/50 focus:ring-pink-400 focus:outline-none"
                      >
                        <option value="">Selecione...</option>
                        {(() => {
                          const barb = barbers.find((b) => b.id === manualBarberId);
                          const selectedSvcs = services.filter((s) => manualServiceIds.includes(s.id));
                          const newDuration = selectedSvcs.reduce((acc, s) => acc + s.duration, 0) || 30;
                          const hours = (barb?.workHours && barb.workHours.length > 0 ? barb.workHours : DEFAULT_WORK_HOURS).filter(
                            (h) => h >= (barb?.startTime || "06:00") && h <= (barb?.endTime || "22:00")
                          );
                          const dayOccupied = appointments
                            .filter((a) => a.date === manualDate && a.barberId === manualBarberId && a.status !== "cancelled")
                            .map((a) => ({
                              barberId: a.barberId,
                              date: a.date,
                              time: a.time,
                              duration: resolveServicesDuration(a.serviceId, a.serviceName, services),
                            }));
                          const cleanManualPhone = manualClientPhone.replace(/\D/g, "");
                          const clientApts = cleanManualPhone.length >= 10
                            ? appointments.filter((a) => a.clientPhone === cleanManualPhone)
                            : [];
                          return hours.map((h) => {
                            const free = isSlotAvailable({
                              slotTime: h,
                              serviceDuration: newDuration,
                              barberId: manualBarberId,
                              date: manualDate,
                              occupiedSlots: dayOccupied,
                            });
                            const clientConflict = free && clientApts.length > 0
                              ? findClientConflict({
                                slotTime: h,
                                serviceDuration: newDuration,
                                date: manualDate,
                                clientAppointments: clientApts,
                                services,
                              })
                              : undefined;
                            const blocked = !free || Boolean(clientConflict);
                            return (
                              <option key={h} value={h} disabled={blocked}>
                                {h} {!free ? "(Ocupado)" : clientConflict ? `(Cliente já tem com ${clientConflict.barberName})` : ""}
                              </option>
                            );
                          });
                        })()}
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowManualAptForm(false)}
                      className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-xs font-bold text-zinc-400 hover:text-white transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={savingManualApt}
                      className="rounded-xl bg-pink-600 hover:bg-pink-500 disabled:opacity-50 text-white px-6 py-2.5 text-xs font-bold transition-all shadow cursor-pointer"
                    >
                      {savingManualApt ? "Salvando..." : "Confirmar Encaixe"}
                    </button>
                  </div>
                </form>
              )}

              {/* Appointments List */}
              <div className="space-y-3">
                {filteredAppointments.length === 0 ? (
                  <div className="text-center py-12 rounded-2xl bg-zinc-900/40 border border-zinc-900 p-6">
                    <p className="text-xs text-zinc-600">Nenhum agendamento correspondente encontrado.</p>
                  </div>
                ) : (
                  filteredAppointments.slice(0, 100).map((apt) => (
                    <div
                      key={apt.id}
                      className="glass-card hover:scale-[1.01] hover:glow-emerald-sm rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all duration-300"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-950 border border-zinc-800 text-amber-500">
                          <Calendar className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-black text-white">{apt.clientName}</h4>
                            <a
                              href={`https://wa.me/55${apt.clientPhone}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[10px] text-zinc-500 hover:text-green-400 transition-colors font-mono"
                            >
                              ({apt.clientPhone})
                            </a>
                          </div>
                          <p className="text-xs text-zinc-300 font-semibold mt-1">
                            {apt.serviceName} • <span className="text-zinc-500">com {apt.barberName}</span>
                          </p>
                          <p className="text-[10px] text-zinc-500 font-bold mt-1">
                            Data: {new Date(apt.date + "T12:00:00").toLocaleDateString("pt-BR")} às{" "}
                            <span className="text-amber-400 font-black">{apt.time}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between md:justify-end gap-3 border-t md:border-0 border-zinc-800 pt-3 md:pt-0">
                        {/* Price */}
                        <div className="text-left md:text-right">
                          <span className="text-[9px] text-zinc-500 uppercase font-bold block">Valor</span>
                          <span className="text-xs font-black text-sky-400 block">{formatPrice(apt.price)}</span>
                        </div>

                        {/* Status / Controls */}
                        <div className="flex items-center gap-2">
                          {apt.status === "completed" && (
                            <span className="rounded bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 text-[9px] font-black text-emerald-400">
                              Realizado
                            </span>
                          )}
                          {apt.status === "cancelled" && (
                            <span className="rounded bg-red-500/10 border border-red-500/20 px-2.5 py-1 text-[9px] font-black text-red-400">
                              Cancelado
                            </span>
                          )}
                          {apt.status === "pending" && (
                            <>
                              <button
                                onClick={() => handleCancelApt(apt.id)}
                                className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 hover:bg-red-500 hover:text-white transition-all shadow-sm flex items-center justify-center cursor-pointer"
                                title="Cancelar Agendamento"
                              >
                                <X className="h-5 w-5" />
                              </button>
                              <a
                                href={getClientReminderLink(apt)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-xl bg-green-600 hover:bg-green-500 text-white px-3.5 py-2 text-xs font-bold transition-all shadow shadow-green-500/10 active:scale-95"
                                title="Enviar Lembrete via WhatsApp"
                              >
                                <WhatsAppIcon className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Lembrete</span>
                              </a>
                              <button
                                onClick={() => handleCompleteApt(apt.id)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 px-3.5 py-2 text-xs font-bold transition-all shadow shadow-emerald-500/10"
                              >
                                <Check className="h-3.5 w-3.5" /> Concluir
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: CLIENTS */}
          {activeTab === "clientes" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 glass-card rounded-2xl p-4">
                <div>
                  <h2 className="text-sm font-bold text-zinc-100 uppercase tracking-wider">Clientes Cadastrados</h2>
                  <p className="text-[11px] text-zinc-300 mt-0.5">Veja a lista de clientes cadastrados no sistema.</p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
                  {!showClientForm && (
                    <button
                      onClick={() => {
                        setEditingClient(null);
                        setClientName("");
                        setClientPhone("");
                        setClientEmail("");
                        setShowClientForm(true);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white px-4 py-2.5 text-xs font-bold transition-all shadow shadow-pink-500/10 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" /> Novo Cliente
                    </button>
                  )}

                  {/* Search Bar */}
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                    <input
                      type="text"
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      placeholder="Pesquisar por nome ou celular"
                      className="w-full rounded-xl bg-zinc-950/90 pl-9 pr-4 py-2.5 text-xs text-pink-300 placeholder:text-zinc-600 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.15)] focus:ring-pink-400 focus:outline-none transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* Client Creator/Editor Form */}
              {showClientForm && (
                <form
                  onSubmit={handleClientSubmit}
                  className="glass-card border border-pink-500/20 shadow-lg shadow-pink-500/5 rounded-2xl p-5 space-y-4 animate-in fade-in slide-in-from-top-3 duration-200"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-pink-400 flex items-center gap-2">
                    <Users className="h-4 w-4" />
                    {editingClient ? "Editar Cliente" : "Cadastrar Novo Cliente"}
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Nome do Cliente</label>
                      <input
                        type="text"
                        required
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Ex: João da Silva"
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-4 py-3 text-xs text-pink-300 placeholder:text-zinc-600 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.25)] focus:ring-pink-400 focus:outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Celular (WhatsApp - com DDD)</label>
                      <input
                        type="text"
                        required
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        placeholder="Ex: (62) 99329-9120"
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-4 py-3 text-xs text-pink-300 placeholder:text-zinc-600 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.25)] focus:ring-pink-400 focus:outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">E-mail (Opcional)</label>
                      <input
                        type="email"
                        value={clientEmail}
                        onChange={(e) => setClientEmail(e.target.value)}
                        placeholder="Ex: joao@gmail.com"
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-4 py-3 text-xs text-pink-300 placeholder:text-zinc-600 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.25)] focus:ring-pink-400 focus:outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowClientForm(false);
                        setEditingClient(null);
                        setClientName("");
                        setClientPhone("");
                        setClientEmail("");
                      }}
                      className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-xs font-bold text-zinc-400 hover:text-white transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="rounded-xl bg-pink-600 hover:bg-pink-500 text-white px-6 py-2.5 text-xs font-bold transition-all shadow"
                    >
                      {editingClient ? "Salvar Alterações" : "Adicionar Cliente"}
                    </button>
                  </div>
                </form>
              )}

              {/* Clients Table */}
              <div className="glass-card rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800 bg-zinc-900/40 text-zinc-500 uppercase tracking-wider font-bold">
                        <th className="p-4">Cliente</th>
                        <th className="p-4">Celular (WhatsApp)</th>
                        <th className="p-4">Cadastrado em</th>
                        <th className="p-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800">
                      {filteredClients.map((client) => (
                        <tr key={client.id} className="hover:bg-zinc-900/40 transition-colors">
                          <td className="p-4 font-bold text-white flex items-center gap-2">
                            <div className="h-7 w-7 rounded-full bg-amber-500/10 text-amber-500 flex items-center justify-center font-bold text-[10px]">
                              {client.name.substring(0, 2).toUpperCase()}
                            </div>
                            <span>{client.name}</span>
                          </td>
                          <td className="p-4 font-mono text-zinc-400">
                            <a
                              href={`https://wa.me/55${client.phone}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-green-400 transition-colors"
                            >
                              {client.phone}
                            </a>
                          </td>
                          <td className="p-4 text-zinc-500">
                            {new Date(client.registeredAt).toLocaleDateString("pt-BR")}
                          </td>
                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <a
                                href={`https://wa.me/55${client.phone}?text=Olá%20${encodeURIComponent(client.name)}!%20Tudo%20bem%3F%20Entramos%20em%20contato%20pelo%20*${encodeURIComponent((shopName || "Salão").toUpperCase())}*.`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-green-500/30 bg-zinc-950 px-2.5 py-1.5 text-[10px] font-bold text-green-500 hover:text-green-400 hover:border-green-500/50 transition-all cursor-pointer"
                              >
                                Mensagem
                              </a>
                              <button
                                onClick={() => handleEditClientClick(client)}
                                className="p-1.5 rounded-lg bg-zinc-950 border border-yellow-500/30 text-yellow-500 hover:text-yellow-400 hover:border-yellow-500/50 transition-colors cursor-pointer"
                                title="Editar"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteClientClick(client.id)}
                                className="p-1.5 rounded-xl bg-red-950/40 border border-red-500 text-red-400 hover:bg-red-650 hover:border-red-500 hover:text-white transition-all shadow-md shadow-red-500/5 hover:shadow-red-500/20 active:scale-90 cursor-pointer"
                                title="Excluir"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredClients.length === 0 && (
                        <tr>
                          <td colSpan={4} className="p-8 text-center text-zinc-600">
                            Nenhum cliente correspondente encontrado.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: GERENCIAR SERVIÇOS */}
          {activeTab === "servicos" && (
            <div className="space-y-4">
              <div className="flex justify-between items-center glass-card rounded-2xl p-4">
                <div>
                  <h2 className="text-sm font-bold text-zinc-100 uppercase tracking-wider">Gerenciador de Serviços</h2>
                  <p className="text-[11px] text-zinc-300 mt-0.5">Configure os serviços disponíveis para agendamento dos clientes.</p>
                </div>
                {!showServiceForm && (
                  <button
                    onClick={() => {
                      setEditingService(null);
                      setServiceName("");
                      setServicePrice("");
                      setServiceDuration("");
                      setShowServiceForm(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white px-4 py-2.5 text-xs font-bold transition-all shadow shadow-pink-500/10"
                  >
                    <Plus className="h-4 w-4" /> Novo Serviço
                  </button>
                )}
              </div>

              {/* Service Creator/Editor Form */}
              {showServiceForm && (
                <form
                  onSubmit={handleServiceSubmit}
                  className="glass-card border border-pink-500/20 shadow-lg shadow-pink-500/5 rounded-2xl p-5 space-y-4 animate-in fade-in slide-in-from-top-3 duration-200"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-pink-400 flex items-center gap-2">
                    <Layers className="h-4 w-4" />
                    {editingService ? "Editar Serviço" : "Cadastrar Novo Serviço"}
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Nome do Serviço</label>
                      <input
                        type="text"
                        required
                        value={serviceName}
                        onChange={(e) => setServiceName(e.target.value)}
                        placeholder="Ex: Corte Degradê"
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-4 py-3 text-xs text-pink-300 placeholder:text-zinc-600 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.25)] focus:ring-pink-400 focus:outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Valor (R$)</label>
                      <input
                        type="number"
                        required
                        step="0.01"
                        value={servicePrice}
                        onChange={(e) => setServicePrice(e.target.value)}
                        placeholder="Ex: 45.00"
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-4 py-3 text-xs text-pink-300 placeholder:text-zinc-600 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.25)] focus:ring-pink-400 focus:outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Duração (Minutos)</label>
                      <input
                        type="number"
                        required
                        value={serviceDuration}
                        onChange={(e) => setServiceDuration(e.target.value)}
                        placeholder="Ex: 30"
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-4 py-3 text-xs text-pink-300 placeholder:text-zinc-600 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.25)] focus:ring-pink-400 focus:outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowServiceForm(false);
                        setEditingService(null);
                      }}
                      className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-xs font-bold text-zinc-400 hover:text-white transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="rounded-xl bg-pink-600 hover:bg-pink-500 text-white px-6 py-2.5 text-xs font-bold transition-all shadow"
                    >
                      {editingService ? "Salvar Alterações" : "Adicionar Serviço"}
                    </button>
                  </div>
                </form>
              )}

              {/* Services List */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {services.map((svc) => (
                  <div
                    key={svc.id}
                    className={`glass-card rounded-2xl p-4 flex justify-between items-start transition-all duration-300 ${svc.isActive === false ? "opacity-50" : "hover:scale-[1.01] hover:glow-emerald-sm"
                      }`}
                  >
                    <div>
                      <h4 className="text-xs font-black text-white">{svc.name}</h4>
                      <div className="flex items-center gap-1 text-[10px] text-zinc-500 mt-1">
                        <Clock className="h-3 w-3" />
                        <span>{formatDuration(svc.duration)}</span>
                      </div>
                      <p className="text-xs font-black text-sky-400 mt-2">{formatPrice(svc.price)}</p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {/* Active toggle */}
                      <button
                        onClick={() => handleToggleServiceActive(svc)}
                        className={`rounded px-2 py-1 text-[9px] font-black transition-all ${svc.isActive === false
                            ? "bg-red-500/10 text-red-400 border border-red-500/20"
                            : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                          }`}
                        title={svc.isActive === false ? "Clique para ativar" : "Clique para desativar"}
                      >
                        {svc.isActive === false ? "Desativo" : "Ativo"}
                      </button>

                      {/* Edit */}
                      <button
                        onClick={() => handleEditServiceClick(svc)}
                        className="p-2 rounded-lg bg-zinc-950 border border-yellow-500/30 text-yellow-500 hover:text-yellow-400 hover:border-yellow-500/50 transition-colors"
                        title="Editar"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>

                      {/* Delete */}
                      <button
                        onClick={() => handleDeleteServiceClick(svc.id)}
                        className="p-2 rounded-xl bg-red-950/40 border border-red-500 text-red-400 hover:bg-red-650 hover:border-red-500 hover:text-white transition-all shadow-md shadow-red-500/5 hover:shadow-red-500/20 active:scale-90"
                        title="Excluir"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: GERENCIAR BARBEIROS */}
          {activeTab === "barbeiros" && (
            <div className="space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-3 glass-card rounded-2xl p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-zinc-100 uppercase tracking-wider">Gerenciador de Profissionais</h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-black border ${barbers.length >= MAX_PROFESSIONALS
                          ? "bg-red-500/15 border-red-500/40 text-red-400"
                          : "bg-pink-500/15 border-pink-500/30 text-pink-300"
                        }`}
                    >
                      {barbers.length}/{MAX_PROFESSIONALS}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-300 mt-0.5">
                    Adicione, edite ou remova até {MAX_PROFESSIONALS} profissionais do seu salão de beleza.
                  </p>
                </div>
                {!showBarberForm && (
                  barbers.length >= MAX_PROFESSIONALS ? (
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 border border-red-500/30 text-red-400 px-3.5 py-2 text-[11px] font-bold">
                      <Lock className="h-3.5 w-3.5" /> Limite {MAX_PROFESSIONALS}/{MAX_PROFESSIONALS} atingido
                    </span>
                  ) : (
                    <button
                      onClick={() => {
                        setEditingBarber(null);
                        setDraftBarberId(`b_${Date.now()}`);
                        setBarberName("");
                        setBarberAvatar("");
                        setBarberPhone("");
                        setBarberCommissionRate("100");
                        setBarberWorkDays([1, 2, 3, 4, 5, 6]);
                        setBarberStartTime("06:00");
                        setBarberEndTime("22:00");
                        setBarberWorkHours(DEFAULT_WORK_HOURS);
                        setBarberBlockedDates("");
                        setShowBarberForm(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white px-4 py-2.5 text-xs font-bold transition-all shadow shadow-pink-500/10 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" /> Nova Profissional
                    </button>
                  )
                )}
              </div>

              {/* Barber Creator/Editor Form */}
              {showBarberForm && (
                <form
                  onSubmit={handleBarberSubmit}
                  className="glass-card border border-pink-500/20 shadow-lg shadow-pink-500/5 rounded-2xl p-5 space-y-4 animate-in fade-in slide-in-from-top-3 duration-200"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-pink-400 flex items-center gap-2">
                    <Scissors className="h-4 w-4" />
                    {editingBarber ? "Editar Profissional" : "Cadastrar Nova Profissional"}
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Nome da Profissional</label>
                      <input
                        type="text"
                        required
                        value={barberName}
                        onChange={(e) => setBarberName(e.target.value)}
                        placeholder="Ex: Rafael Silva"
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-4 py-3 text-xs text-pink-300 placeholder:text-zinc-650 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.25)] focus:ring-pink-400 focus:outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Celular (WhatsApp - com DDD)</label>
                      <input
                        type="text"
                        value={barberPhone}
                        onChange={(e) => setBarberPhone(e.target.value)}
                        placeholder="Ex: (62) 99329-9120"
                        className="w-full rounded-xl bg-zinc-950 mt-1.5 px-4 py-3 text-xs text-pink-300 placeholder:text-zinc-650 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.25)] focus:ring-pink-400 focus:outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Comissão / Ganho (%)</label>
                      <div className="mt-1.5 flex items-center rounded-xl bg-zinc-950 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.25)] focus-within:ring-pink-400 overflow-hidden">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          required
                          value={barberCommissionRate}
                          onChange={(e) => setBarberCommissionRate(e.target.value)}
                          placeholder="100"
                          className="w-full bg-transparent px-4 py-3 text-xs text-pink-300 placeholder:text-zinc-650 focus:outline-none"
                        />
                        <span className="pr-4 text-xs font-extrabold text-amber-400">%</span>
                      </div>
                      <p className="text-[10px] text-zinc-400 mt-1">
                        Padrão 100%. Reduza se o colaborador receber porcentagem (ex: 50%).
                      </p>
                    </div>

                    <div className="md:col-span-2">
                      <div className="rounded-2xl bg-zinc-950/80 border border-zinc-800 p-4 flex flex-col items-center text-center gap-3">
                        <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-pink-500/60 bg-zinc-900 shrink-0 aspect-square flex items-center justify-center shadow-lg">
                          {barberAvatar ? (
                            <img src={barberAvatar} alt="Prévia" className="w-full h-full object-cover" />
                          ) : (
                            <Users className="h-8 w-8 text-zinc-600" />
                          )}
                        </div>
                        <div>
                          <p className="text-xs font-extrabold text-white">Foto da Profissional (Upload Direto)</p>
                          <p className="text-[10px] text-zinc-400 mt-0.5 max-w-xs">
                            A imagem é redimensionada e comprimida automaticamente para 300px WebP leve (~15 KB).
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                          <label className="inline-flex items-center gap-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white px-4 py-2 text-xs font-bold transition-all cursor-pointer active:scale-95 shadow">
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingAvatar}
                              className="sr-only"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                e.target.value = "";
                                if (!file) return;
                                const toastId = toast.loading("Comprimindo e enviando foto...");
                                setUploadingAvatar(true);
                                try {
                                  const optimizedBlob = await compressImageFile(file, 300, 0.78, true);
                                  const tenantEmail = await resolveAdminTenantEmail();
                                  const targetBarberId = editingBarber?.id || draftBarberId || `b_${Date.now()}`;
                                  if (!editingBarber && !draftBarberId) setDraftBarberId(targetBarberId);
                                  const publicUrl = await uploadBarberAvatarToSupabase(optimizedBlob, tenantEmail, targetBarberId);
                                  if (publicUrl) {
                                    setBarberAvatar(publicUrl);
                                    if (editingBarber) {
                                      await updateBarber({ ...editingBarber, avatar: publicUrl });
                                      setEditingBarber({ ...editingBarber, avatar: publicUrl });
                                    }
                                    toast.success("Foto enviada!", { id: toastId });
                                  } else {
                                    toast.error("Falha no upload. Tente novamente.", { id: toastId });
                                  }
                                } catch (err: any) {
                                  toast.error(err?.message || "Erro ao processar/enviar foto.", { id: toastId });
                                } finally {
                                  setUploadingAvatar(false);
                                  toast.dismiss(toastId);
                                }
                              }}
                            />
                            <Upload className="h-3.5 w-3.5 shrink-0" />
                            <span>{uploadingAvatar ? "Enviando..." : barberAvatar ? "Trocar Foto" : "Enviar Foto"}</span>
                          </label>
                          {barberAvatar && (
                            <button
                              type="button"
                              onClick={() => setBarberAvatar("")}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-red-500/50 text-zinc-200 hover:text-red-400 px-4 py-2 text-xs font-bold transition-all cursor-pointer active:scale-95"
                            >
                              <Trash2 className="h-3.5 w-3.5 shrink-0" />
                              <span>Excluir Foto</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                    {/* Dias de Atendimento */}
                    <div className="md:col-span-2">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400 block mb-2">Dias de Atendimento</label>
                      <div className="flex flex-wrap gap-2">
                        {weekdaysList.map((day) => {
                          const isChecked = barberWorkDays.includes(day.value);
                          return (
                            <button
                              key={day.value}
                              type="button"
                              onClick={() => {
                                if (isChecked) {
                                  if (barberWorkDays.length > 1) {
                                    setBarberWorkDays(barberWorkDays.filter(d => d !== day.value));
                                  }
                                } else {
                                  setBarberWorkDays([...barberWorkDays, day.value].sort());
                                }
                              }}
                              className={`px-3 py-2 text-xs font-bold rounded-xl border transition-all ${isChecked
                                  ? "bg-pink-600 text-white border-pink-600 shadow-md shadow-pink-600/10"
                                  : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white"
                                }`}
                            >
                              {day.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Horários de Início e Fim */}
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400 block mb-1.5">Horário do Turno</label>
                      <div className="flex items-center gap-2">
                        <select
                          value={barberStartTime}
                          onChange={(e) => {
                            const newStart = e.target.value;
                            setBarberStartTime(newStart);
                            const updated = DEFAULT_WORK_HOURS.filter(h => h >= newStart && h <= barberEndTime);
                            setBarberWorkHours(updated);
                          }}
                          className="flex-1 rounded-xl bg-zinc-950 px-3 py-2.5 text-xs text-white ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.15)] focus:ring-2 focus:ring-pink-400 focus:outline-none"
                        >
                          {hourOptions.map(h => <option key={h} value={h}>{h}</option>)}
                        </select>
                        <span className="text-xs text-zinc-600 font-bold">até</span>
                        <select
                          value={barberEndTime}
                          onChange={(e) => {
                            const newEnd = e.target.value;
                            setBarberEndTime(newEnd);
                            const updated = DEFAULT_WORK_HOURS.filter(h => h >= barberStartTime && h <= newEnd);
                            setBarberWorkHours(updated);
                          }}
                          className="flex-1 rounded-xl bg-zinc-950 px-3 py-2.5 text-xs text-white ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.15)] focus:ring-2 focus:ring-pink-400 focus:outline-none"
                        >
                          {hourOptions.map(h => <option key={h} value={h}>{h}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Horários Individuais Editáveis */}
                  <div className="pt-2">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400 block mb-2">
                      Horários de Atendimento Individuais (Selecione para Ativar/Desativar)
                    </label>
                    <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
                      {DEFAULT_WORK_HOURS.map((hour) => {
                        const isChecked = barberWorkHours.includes(hour);
                        return (
                          <button
                            key={hour}
                            type="button"
                            onClick={() => {
                              if (isChecked) {
                                setBarberWorkHours(barberWorkHours.filter((h) => h !== hour));
                              } else {
                                setBarberWorkHours([...barberWorkHours, hour].sort());
                              }
                            }}
                            className={`px-2 py-1.5 text-center text-xs font-bold rounded-xl border transition-all ${isChecked
                                ? "bg-pink-600 text-white border-pink-600 shadow-md shadow-pink-600/10"
                                : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white"
                              }`}
                          >
                            {hour}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400 block">Datas de Folga Específicas / Bloqueios (Formato: AAAA-MM-DD, separados por vírgula)</label>
                    <input
                      type="text"
                      value={barberBlockedDates}
                      onChange={(e) => setBarberBlockedDates(e.target.value)}
                      placeholder="Ex: 2026-06-12, 2026-06-25 (deixe em branco se nenhuma)"
                      className="w-full rounded-xl bg-zinc-950 mt-1.5 px-4 py-3 text-xs text-pink-300 placeholder:text-zinc-650 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.25)] focus:ring-pink-400 focus:outline-none transition-all"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowBarberForm(false);
                        setEditingBarber(null);
                        setDraftBarberId(null);
                        setBarberName("");
                        setBarberAvatar("");
                        setBarberPhone("");
                        setBarberCommissionRate("100");
                        setBarberWorkDays([1, 2, 3, 4, 5, 6]);
                        setBarberStartTime("06:00");
                        setBarberEndTime("22:00");
                        setBarberWorkHours(DEFAULT_WORK_HOURS);
                        setBarberBlockedDates("");
                      }}
                      className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-xs font-bold text-zinc-400 hover:text-white transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={uploadingAvatar}
                      className="rounded-xl bg-pink-600 hover:bg-pink-500 disabled:opacity-50 text-white px-6 py-2.5 text-xs font-bold transition-all shadow"
                    >
                      {editingBarber ? "Salvar Alterações" : "Adicionar Profissional"}
                    </button>
                  </div>
                </form>
              )}

              {/* Barbers List */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {barbers.map((barber) => {
                  const shortPhone = formatShortPhone(barber.phone);
                  return (
                    <div
                      key={barber.id}
                      className="glass-card hover:scale-[1.01] hover:glow-emerald-sm rounded-2xl p-4 flex justify-between items-center gap-3 transition-all duration-300"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <img
                          src={barber.avatar}
                          alt={barber.name}
                          className="w-12 h-12 shrink-0 aspect-square rounded-full object-cover border-2 border-zinc-800 shadow"
                        />
                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs font-black text-white uppercase tracking-wider truncate">{barber.name}</h4>
                          <div className="mt-1">
                            <span className="inline-block text-[10px] font-extrabold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
                              Comissão: {normalizeCommissionRate(barber.commissionRate)}%
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-1 whitespace-nowrap overflow-hidden">
                            <span className="text-[10px] text-zinc-400 font-bold shrink-0">Profissional</span>
                            {shortPhone && (
                              <>
                                <span className="text-[10px] text-zinc-600 shrink-0">•</span>
                                <span className="text-[10px] text-zinc-300 font-mono font-bold truncate">
                                  {shortPhone}
                                </span>
                              </>
                            )}
                          </div>

                          {/* Exibição da Escala/Horários */}
                          <div className="text-[10px] text-zinc-500 mt-1 space-y-0.5 font-medium">
                            <p className="truncate">
                              🕒 Turno: <span className="text-amber-500 font-semibold">{barber.startTime || "06:00"} - {barber.endTime || "22:00"}</span>
                            </p>
                            <p className="truncate">
                              📅 Dias: <span className="text-zinc-300 font-semibold">
                                {barber.workDays && barber.workDays.length > 0
                                  ? barber.workDays.map((d) => weekdaysList.find((w) => w.value === d)?.label).join(", ")
                                  : "Nenhum dia cadastrado"}
                              </span>
                            </p>
                            {barber.blockedDates && barber.blockedDates.length > 0 && (
                              <p className="truncate">
                                🚫 Folgas: <span className="text-red-400 font-semibold">{barber.blockedDates.join(", ")}</span>
                              </p>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Edit */}
                        <button
                          onClick={() => handleEditBarberClick(barber)}
                          className="p-2 rounded-lg bg-zinc-950 border border-yellow-500/30 text-yellow-500 hover:text-yellow-400 hover:border-yellow-500/50 transition-colors"
                          title="Editar"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>

                        {/* Delete */}
                        <button
                          onClick={() => handleDeleteBarberClick(barber.id)}
                          className="p-2 rounded-xl bg-red-950/40 border border-red-500 text-red-400 hover:bg-red-650 hover:border-red-500 hover:text-white transition-all shadow-md shadow-red-500/5 hover:shadow-red-500/20 active:scale-90"
                          title="Excluir"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 6: PROFILE */}
          {activeTab === "perfil" && (
            <div className="space-y-6 animate-fade-in text-left">
              <div className="space-y-1">
                <h2 className="text-xl font-extrabold text-white">Meu Salão</h2>
                <p className="text-xs text-zinc-400">
                  Personalize as informações de visualização do seu salão para seus clientes.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Form Column */}
                <div className="md:col-span-2 glass-card border border-pink-500/20 shadow-lg shadow-pink-500/5 rounded-3xl p-6 space-y-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!shopName.trim()) {
                        toast.error("Por favor, preencha o nome do salão.");
                        return;
                      }
                      setSavingProfile(true);
                      try {
                        const localUser = getCurrentUser();
                        const tenantEmail = isSupabaseConfigured
                          ? (await supabase.auth.getSession()).data.session?.user?.email || "default"
                          : localUser?.email || "default";

                        await updateBarberShopProfile({
                          tenantId: tenantEmail,
                          name: shopName,
                          slug: shopSlug.trim() || undefined,
                          logoUrl: shopLogoUrl.trim() || undefined,
                        });
                        await loadAllData();
                      } catch (error) {
                        console.error(error);
                      } finally {
                        setSavingProfile(false);
                      }
                    }}
                    className="space-y-4"
                  >
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Nome do Salão</label>
                      <input
                        type="text"
                        required
                        value={shopName}
                        onChange={(e) => setShopName(e.target.value)}
                        placeholder="Ex: BellaDonna Studio"
                        className="w-full rounded-xl bg-zinc-950/90 px-4 py-3.5 text-sm text-pink-300 placeholder:text-zinc-650 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.25)] focus:ring-pink-400 focus:outline-none transition-all mt-1.5"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">
                        Link Amigável (Opcional — Esconde seu E-mail)
                      </label>
                      <input
                        type="text"
                        value={shopSlug}
                        onChange={(e) => setShopSlug(sanitizeSlug(e.target.value))}
                        placeholder="ex: belladonna-studio"
                        className="w-full rounded-xl bg-zinc-950/90 px-4 py-3 text-xs font-mono text-pink-300 placeholder:text-zinc-600 ring-2 ring-pink-500/30 focus:ring-pink-400 focus:outline-none transition-all mt-1.5"
                      />
                      <p className="text-[10px] text-zinc-400 mt-1">
                        Use apenas letras minúsculas, números e hífens. Links antigos com e-mail continuam funcionando normalmente.
                      </p>
                      {shopSlug.trim() && (
                        <div className="mt-2 rounded-xl bg-pink-950/30 border border-pink-500/30 px-3 py-2 text-[11px] font-mono text-pink-300 break-all">
                          Preview: {typeof window !== "undefined" ? window.location.origin : "https://belladonnastudiogo.netlify.app"}/client?t={shopSlug.trim()}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl bg-zinc-950/80 border border-zinc-800 p-4 flex flex-col items-center text-center gap-3">
                      <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-pink-500/60 bg-zinc-900 shrink-0 aspect-square flex items-center justify-center shadow-lg">
                        {shopLogoUrl.trim() ? (
                          <img
                            src={shopLogoUrl}
                            alt="Logo do Salão"
                            className="w-full h-full object-cover"
                            onError={() => setShopLogoUrl("")}
                          />
                        ) : (
                          <BarberGoLogo className="w-20 h-20 scale-110" animate={false} />
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-pink-400">
                          Logotipo do Salão (Upload Leve)
                        </p>
                        <p className="text-[10px] text-zinc-400 mt-1 max-w-xs leading-relaxed">
                          Otimizada automaticamente no navegador para 400px WebP leve. Substitui a foto anterior sem acumular espaço e atualiza a prévia do WhatsApp.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <label className="inline-flex items-center gap-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white px-4 py-2 text-xs font-bold transition-all cursor-pointer active:scale-95 shadow">
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingLogo}
                            className="sr-only"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (!file) return;
                              const toastId = toast.loading("Processando e enviando imagem...");
                              setUploadingLogo(true);
                              try {
                                const optimizedBlob = await compressImageFile(file, 400, 0.8);
                                const tenantEmail = await resolveAdminTenantEmail();
                                const publicUrl = await uploadLogoToSupabase(optimizedBlob, tenantEmail);
                                if (publicUrl) {
                                  setShopLogoUrl(publicUrl);
                                  if (shopName.trim()) {
                                    await updateBarberShopProfile({
                                      tenantId: tenantEmail,
                                      name: shopName,
                                      slug: shopSlug.trim() || undefined,
                                      logoUrl: publicUrl,
                                    });
                                  }
                                  toast.success("Logo atualizada e salva!", { id: toastId });
                                } else {
                                  toast.error("Falha no upload. Tente novamente.", { id: toastId });
                                }
                              } catch (err: any) {
                                console.error(err);
                                toast.error(err?.message || "Erro ao processar/enviar imagem.", { id: toastId });
                              } finally {
                                setUploadingLogo(false);
                                toast.dismiss(toastId);
                              }
                            }}
                          />
                          <Upload className="h-3.5 w-3.5 shrink-0" />
                          <span>{uploadingLogo ? "Enviando..." : shopLogoUrl.trim() ? "Trocar Logo" : "Enviar Logo"}</span>
                        </label>
                        {shopLogoUrl.trim() && (
                          <button
                            type="button"
                            disabled={uploadingLogo}
                            onClick={async () => {
                              setShopLogoUrl("");
                              try {
                                const tenantEmail = await resolveAdminTenantEmail();
                                if (shopName.trim()) {
                                  await updateBarberShopProfile({
                                    tenantId: tenantEmail,
                                    name: shopName,
                                    slug: shopSlug.trim() || undefined,
                                    logoUrl: undefined,
                                  });
                                }
                                toast.success("Logo removida! Usando logo padrão do aplicativo.");
                              } catch (err) {
                                console.error(err);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-red-500/50 text-zinc-200 hover:text-red-400 px-4 py-2 text-xs font-bold transition-all cursor-pointer active:scale-95"
                          >
                            <Trash2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Remover</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="w-full rounded-xl bg-pink-600 py-3.5 text-xs font-bold tracking-wide text-white hover:bg-pink-500 active:scale-95 transition-all shadow-lg shadow-pink-500/10 flex items-center justify-center gap-2 mt-2"
                    >
                      {savingProfile ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" />
                          <span>Salvando...</span>
                        </>
                      ) : (
                        <span>SALVAR CONFIGURAÇÕES</span>
                      )}
                    </button>
                  </form>
                </div>

                {/* Live Preview Column */}
                <div className="glass-card rounded-3xl p-6 flex flex-col items-center justify-center text-center space-y-4 glow-emerald-sm">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Visualização do Cliente</span>

                  {/* Phone Mockup Header Section */}
                  <div className="w-full max-w-[240px] glass-card rounded-2xl p-5 shadow-xl glow-emerald-sm">
                    <div className="flex flex-col items-center space-y-3">
                      {/* Circle styled logo container */}
                      <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-amber-500 flex items-center justify-center bg-zinc-900/50 shadow-inner shrink-0 aspect-square">
                        {shopLogoUrl.trim() ? (
                          <img
                            src={shopLogoUrl}
                            alt="Logo Salão"
                            className="w-full h-full object-cover"
                            onError={() => setShopLogoUrl("")}
                          />
                        ) : (
                          <BarberGoLogo className="w-16 h-16 scale-110" animate={false} />
                        )}
                      </div>
                      <div className="text-center w-full">
                        <h3 className="text-xs font-black text-white truncate max-w-full">
                          {shopName.trim() || "Meu Salão"}
                        </h3>
                        <span className="text-[9px] text-zinc-500 font-semibold uppercase tracking-wider mt-0.5 block">BellaDonna Studio GO</span>
                      </div>
                    </div>
                  </div>

                  <p className="text-[10px] text-zinc-500 leading-relaxed max-w-[200px]">
                    Este é o cabeçalho que seus clientes verão ao abrir o aplicativo pelo celular para agendar serviços.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB: MASTER ADMIN */}
          {activeTab === "master" && session?.email === "gleidmircristino@hotmail.com" && (
            <MasterAdminPanel />
          )}

        </main>
      </div>

      {/* Footer */}
      <footer className="py-4 text-center text-[10px] text-zinc-600 border-t border-zinc-900 bg-zinc-950">
        Painel de Gerenciamento BellaDonna Studio GO — Todos os direitos reservados.
      </footer>

      {/* Early Subscription Modal */}
      {showSubscriptionModal && (
        <div className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-4xl w-full p-6 sm:p-8 relative my-8 max-h-[90vh] overflow-y-auto shadow-2xl animate-in zoom-in-95 duration-200">
            <button
              onClick={() => setShowSubscriptionModal(false)}
              className="absolute top-4 right-4 p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="text-center max-w-2xl mx-auto mb-6">
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                Planos de Assinatura
              </h2>
              <p className="text-zinc-400 text-xs mt-1">
                Selecione um plano e realize o pagamento para prolongar o acesso do seu salão de beleza.
              </p>
            </div>

            <SubscriptionSection
              selectedPlan={selectedPlan}
              setSelectedPlan={setSelectedPlan}
              handleCopyPixKey={handleCopyPixKey}
              shopName={shopName}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// SubscriptionSection component helper
function SubscriptionSection({
  selectedPlan,
  setSelectedPlan,
  handleCopyPixKey,
  shopName
}: {
  selectedPlan: "mensal" | "trimestral" | "semestral" | "anual";
  setSelectedPlan: (plan: "mensal" | "trimestral" | "semestral" | "anual") => void;
  handleCopyPixKey: () => void;
  shopName: string;
}) {
  const plans = [
    { id: "mensal" as const, name: "Mensal", price: "R$ 29,90", rawPrice: 29.90, desc: "Acesso por 30 dias", detail: "R$ 29,90 / mês" },
    { id: "trimestral" as const, name: "Trimestral", price: "R$ 74,90", rawPrice: 74.90, desc: "Acesso por 90 dias", detail: "R$ 24,96 / mês", popular: true },
    { id: "semestral" as const, name: "Semestral", price: "R$ 139,90", rawPrice: 139.90, desc: "Acesso por 180 dias", detail: "R$ 23,31 / mês" },
    { id: "anual" as const, name: "Anual", price: "R$ 239,90", rawPrice: 239.90, desc: "Acesso por 365 dias", detail: "R$ 19,99 / mês", bestDeal: true },
  ];

  const currentPlan = plans.find(p => p.id === selectedPlan)!;

  const getWhatsAppLink = () => {
    const message = `Olá Gleidmir! Realizei o pagamento do plano *${currentPlan.name}* (${currentPlan.price}) para o meu salão *${shopName.toUpperCase()}* no aplicativo *BellaDonna Studio GO*. Aqui está o comprovante!`;
    return `https://wa.me/5562993299120?text=${encodeURIComponent(message)}`;
  };

  return (
    <div className="space-y-6 text-left">
      {/* Plans grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {plans.map((p) => {
          const isSelected = selectedPlan === p.id;
          return (
            <button
              key={p.id}
              onClick={() => setSelectedPlan(p.id)}
              className={`relative flex flex-col justify-between p-5 rounded-2xl border text-left transition-all hover:scale-[1.02] active:scale-[0.98] ${isSelected
                  ? "bg-amber-500/10 border-amber-500 ring-2 ring-amber-500/30"
                  : "bg-zinc-900/40 border-zinc-900 hover:border-zinc-800"
                }`}
            >
              {p.popular && (
                <span className="absolute -top-2.5 left-4 rounded-full bg-amber-500 text-zinc-950 font-black text-[9px] px-2 py-0.5 uppercase tracking-wide">
                  Mais Popular
                </span>
              )}
              {p.bestDeal && (
                <span className="absolute -top-2.5 left-4 rounded-full bg-emerald-500 text-zinc-950 font-black text-[9px] px-2 py-0.5 uppercase tracking-wide">
                  Melhor Preço
                </span>
              )}
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">{p.name}</h3>
                <p className="text-2xl font-extrabold text-white mt-2">{p.price}</p>
                <p className="text-[10px] text-zinc-500 mt-1">{p.detail}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-zinc-900/60 w-full">
                <p className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {p.desc}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Pix Details */}
      <div className="bg-zinc-900/60 border border-zinc-900 rounded-3xl p-6">
        <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-4 flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-emerald-400" />
          Pagamento do Plano {currentPlan.name}
        </h3>

        <div className="flex flex-col gap-6">
          {/* Key and Info Container */}
          <div className="w-full space-y-4">
            <p className="text-xs text-zinc-400">
              Realize o pagamento utilizando a chave Pix celular abaixo:
            </p>

            <div className="space-y-3">
              {/* Copiar Chave */}
              <div className="rounded-2xl bg-zinc-950 p-4 border border-zinc-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[9px] text-zinc-500 uppercase font-black block">Chave Pix (Celular)</span>
                  <span className="text-sm font-mono font-bold text-white truncate block">
                    (62) 99329-9120
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyPixKey}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 px-3.5 py-2 text-xs font-bold transition-all shrink-0 active:scale-95 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar</span>
                </button>
              </div>

              {/* Account details */}
              <div className="grid grid-cols-2 gap-3 text-[10px] bg-zinc-950/40 p-3 rounded-xl border border-zinc-900">
                <div>
                  <span className="text-zinc-500 uppercase font-bold block">Favorecido</span>
                  <span className="text-zinc-300 font-semibold block">Gleidmir Cristino Dos Santos</span>
                </div>
                <div>
                  <span className="text-zinc-500 uppercase font-bold block">Banco</span>
                  <span className="text-zinc-300 font-semibold block">Neon Pagamentos S.A.</span>
                </div>
              </div>
            </div>

            {/* Enviar Comprovante WhatsApp */}
            <a
              href={getWhatsAppLink()}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-green-600 hover:bg-green-500 text-white py-3.5 text-xs font-bold transition-all shadow-lg shadow-green-600/15 active:scale-[0.99]"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
              </svg>
              <span>Enviar Comprovante pelo WhatsApp</span>
            </a>
          </div>
        </div>
      </div>

    </div>
  );
}

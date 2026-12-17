-- ====================================================
-- SCRIPT DE INICIALIZAÇÃO DO BANCO DE DADOS (SUPABASE)
-- Execute este script no SQL Editor do seu painel Supabase
-- ====================================================

-- Habilitar a extensão UUID se não estiver ativa
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Tabela de Barbeiros
CREATE TABLE IF NOT EXISTS public.barbers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    avatar TEXT NOT NULL,
    phone TEXT,
    work_days TEXT DEFAULT '[1,2,3,4,5,6]',
    start_time TEXT DEFAULT '08:00',
    end_time TEXT DEFAULT '19:00',
    blocked_dates TEXT DEFAULT '[]',
    work_hours TEXT DEFAULT '["06:00","06:30","07:00","07:30","08:00","08:30","09:00","09:30","10:00","10:30","11:00","11:30","12:00","12:30","13:00","13:30","14:00","14:30","15:00","15:30","16:00","16:30","17:00","17:30","18:00","18:30","19:00","19:30","20:00","20:30","21:00","21:30","22:00"]',
    commission_rate NUMERIC(5,2) DEFAULT 100 NOT NULL,
    tenant_id TEXT DEFAULT 'default' NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.barbers ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(5,2) DEFAULT 100 NOT NULL;

-- Habilitar Row Level Security (RLS) para Barbeiros (Leitura pública, escrita autenticada por tenant)
ALTER TABLE public.barbers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Leitura pública de barbeiros" ON public.barbers FOR SELECT USING (true);
CREATE POLICY "Escrita para admins autenticados" ON public.barbers FOR ALL TO authenticated 
    USING (tenant_id = (auth.jwt() ->> 'email'::text))
    WITH CHECK (tenant_id = (auth.jwt() ->> 'email'::text));

-- 2. Tabela de Serviços
CREATE TABLE IF NOT EXISTS public.services (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    price NUMERIC(10,2) NOT NULL,
    duration INTEGER NOT NULL, -- em minutos
    description TEXT,
    image_url TEXT,
    is_active BOOLEAN DEFAULT true NOT NULL,
    tenant_id TEXT DEFAULT 'default' NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Habilitar RLS para Serviços (Leitura pública, escrita autenticada por tenant)
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Leitura pública de serviços" ON public.services FOR SELECT USING (true);
CREATE POLICY "Escrita de serviços para admins" ON public.services FOR ALL TO authenticated 
    USING (tenant_id = (auth.jwt() ->> 'email'::text))
    WITH CHECK (tenant_id = (auth.jwt() ->> 'email'::text));

-- 3. Tabela de Clientes
CREATE TABLE IF NOT EXISTS public.clients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    tenant_id TEXT DEFAULT 'default' NOT NULL,
    registered_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Criar índice para busca rápida por telefone (único por barbearia)
DROP INDEX IF EXISTS public.clients_phone_idx;
CREATE UNIQUE INDEX IF NOT EXISTS clients_tenant_phone_idx ON public.clients (tenant_id, phone);

-- Habilitar RLS para Clientes (Leitura/escrita controlada por tenant)
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir leitura de clientes" ON public.clients;
CREATE POLICY "Permitir leitura de clientes" ON public.clients FOR SELECT TO authenticated
    USING (tenant_id = (auth.jwt() ->> 'email'::text));
DROP POLICY IF EXISTS "Permitir inserção de clientes" ON public.clients;
CREATE POLICY "Permitir inserção de clientes" ON public.clients FOR INSERT WITH CHECK (tenant_id IS NOT NULL);
DROP POLICY IF EXISTS "Gerenciamento total de clientes por admins" ON public.clients;
CREATE POLICY "Gerenciamento total de clientes por admins" ON public.clients FOR ALL TO authenticated 
    USING (tenant_id = (auth.jwt() ->> 'email'::text))
    WITH CHECK (tenant_id = (auth.jwt() ->> 'email'::text));

-- 4. Tabela de Agendamentos
CREATE TABLE IF NOT EXISTS public.appointments (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    client_phone TEXT NOT NULL,
    service_id TEXT NOT NULL,
    service_name TEXT NOT NULL,
    price NUMERIC(10,2) NOT NULL,
    barber_id TEXT NOT NULL,
    barber_name TEXT NOT NULL,
    date DATE NOT NULL,
    time TEXT NOT NULL,
    status TEXT DEFAULT 'pending' NOT NULL, -- 'pending', 'completed', 'cancelled'
    tenant_id TEXT DEFAULT 'default' NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Habilitar RLS para Agendamentos (Controle refinado por tenant e RPCs públicas para cliente)
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir criar agendamentos" ON public.appointments;
CREATE POLICY "Permitir criar agendamentos" ON public.appointments FOR INSERT WITH CHECK (tenant_id IS NOT NULL);
DROP POLICY IF EXISTS "Permitir leitura de agendamentos" ON public.appointments;
CREATE POLICY "Permitir leitura de agendamentos" ON public.appointments FOR SELECT TO authenticated
    USING (tenant_id = (auth.jwt() ->> 'email'::text));
DROP POLICY IF EXISTS "Permitir atualização de agendamentos por admins" ON public.appointments;
CREATE POLICY "Permitir atualização de agendamentos por admins" ON public.appointments FOR UPDATE TO authenticated 
    USING (tenant_id = (auth.jwt() ->> 'email'::text))
    WITH CHECK (tenant_id = (auth.jwt() ->> 'email'::text));
DROP POLICY IF EXISTS "Permitir cancelamento pelo próprio cliente" ON public.appointments;
DROP POLICY IF EXISTS "Permitir exclusão de agendamentos por admins" ON public.appointments;
CREATE POLICY "Permitir exclusão de agendamentos por admins" ON public.appointments FOR DELETE TO authenticated 
    USING (tenant_id = (auth.jwt() ->> 'email'::text));
DROP POLICY IF EXISTS "Permitir exclusão pelo próprio cliente" ON public.appointments;


-- ====================================================
-- CARGA INICIAL DE DADOS (OPCIONAL/RECOMENDADO)
-- ====================================================

-- Inserir Barbeiros Iniciais (caso não existam)
INSERT INTO public.barbers (id, name, avatar, phone, work_days, start_time, end_time, blocked_dates, work_hours) VALUES
('b1', 'PASTOR', 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&h=150&fit=crop&crop=face', '5562993299120', '[1,2,3,4,5,6]', '08:00', '19:00', '[]', '["06:00","06:30","07:00","07:30","08:00","08:30","09:00","09:30","10:00","10:30","11:00","11:30","12:00","12:30","13:00","13:30","14:00","14:30","15:00","15:30","16:00","16:30","17:00","17:30","18:00","18:30","19:00","19:30","20:00","20:30","21:00","21:30","22:00"]'),
('b2', 'RAFAEL', 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&h=150&fit=crop&crop=face', '5562993299120', '[1,2,3,4,5,6]', '08:00', '19:00', '[]', '["06:00","06:30","07:00","07:30","08:00","08:30","09:00","09:30","10:00","10:30","11:00","11:30","12:00","12:30","13:00","13:30","14:00","14:30","15:00","15:30","16:00","16:30","17:00","17:30","18:00","18:30","19:00","19:30","20:00","20:30","21:00","21:30","22:00"]'),
('b3', 'ANDRÉ', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop&crop=face', '5562993299120', '[1,2,3,4,5,6]', '08:00', '19:00', '[]', '["06:00","06:30","07:00","07:30","08:00","08:30","09:00","09:30","10:00","10:30","11:00","11:30","12:00","12:30","13:00","13:30","14:00","14:30","15:00","15:30","16:00","16:30","17:00","17:30","18:00","18:30","19:00","19:30","20:00","20:30","21:00","21:30","22:00"]'),
('b4', 'BRUNO', 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&h=150&fit=crop&crop=face', '5562993299120', '[1,2,3,4,5,6]', '08:00', '19:00', '[]', '["06:00","06:30","07:00","07:30","08:00","08:30","09:00","09:30","10:00","10:30","11:00","11:30","12:00","12:30","13:00","13:30","14:00","14:30","15:00","15:30","16:00","16:30","17:00","17:30","18:00","18:30","19:00","19:30","20:00","20:30","21:00","21:30","22:00"]')
ON CONFLICT (id) DO NOTHING;

-- Inserir Serviços Iniciais (caso não existam)
INSERT INTO public.services (id, name, price, duration, is_active) VALUES
('s1', 'Cabelo + Barba e Sobrancelha', 80.00, 60, true),
('s2', 'Corte + Cavanhaque + Sobrancelha', 60.00, 60, true),
('s3', 'Depilação a Cera / Nariz e Orelhas', 10.00, 10, true),
('s4', 'Luzes', 100.00, 60, true),
('s5', 'Pezinho', 10.00, 15, true),
('s6', 'Pigmentação', 30.00, 50, true),
('s7', 'Platinado', 120.00, 60, true),
('s8', 'Sobrancelha', 10.00, 10, true),
('s9', 'Barba', 35.00, 30, true),
('s10', 'Barba + Pezinho + Sobrancelha', 50.00, 40, true),
('s11', 'Cabelo', 35.00, 30, true),
('s12', 'Cabelo + Barba', 70.00, 50, true),
('s13', 'Cabelo + Bigode + Sobrancelha', 50.00, 50, true),
('s14', 'Cabelo + Pigmentação', 70.00, 50, true)
ON CONFLICT (id) DO NOTHING;


-- 5. Tabela de Perfis de Salões (Tenant Profiles)
CREATE TABLE IF NOT EXISTS public.barber_shops (
    tenant_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT,
    logo_url TEXT,
    subscription_plan TEXT DEFAULT 'mensal',
    subscription_status TEXT DEFAULT 'expired',
    subscription_expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.barber_shops ADD COLUMN IF NOT EXISTS slug TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS barber_shops_slug_unique_idx
  ON public.barber_shops (lower(slug))
  WHERE slug IS NOT NULL AND slug <> '';

-- Habilitar RLS para Perfis de Barbearias (Leitura pública, escrita autenticada pelo respectivo admin)
ALTER TABLE public.barber_shops ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Leitura pública de perfis" ON public.barber_shops FOR SELECT USING (true);
CREATE POLICY "Escrita de perfis para admins" ON public.barber_shops FOR ALL TO authenticated 
    USING (tenant_id = (auth.jwt() ->> 'email'::text) OR (auth.jwt() ->> 'email'::text) = 'gleidmircristino@hotmail.com')
    WITH CHECK (tenant_id = (auth.jwt() ->> 'email'::text) OR (auth.jwt() ->> 'email'::text) = 'gleidmircristino@hotmail.com');


-- ====================================================
-- TRIGGERS E FUNÇÕES DE SEGURANÇA E EXCLUSÃO
-- ====================================================

-- 1. Função executada quando um usuário do Auth é deletado diretamente no Supabase
CREATE OR REPLACE FUNCTION public.handle_deleted_auth_user()
RETURNS TRIGGER
AS $$
BEGIN
  DELETE FROM public.appointments WHERE tenant_id = OLD.email;
  DELETE FROM public.clients WHERE tenant_id = OLD.email;
  DELETE FROM public.services WHERE tenant_id = OLD.email;
  DELETE FROM public.barbers WHERE tenant_id = OLD.email;
  DELETE FROM public.barber_shops WHERE tenant_id = OLD.email;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public;

-- Revoga a execução pública por segurança (Advisor do Supabase)
REVOKE EXECUTE ON FUNCTION public.handle_deleted_auth_user() FROM PUBLIC, anon, authenticated;

-- Trigger para automatizar a limpeza caso o e-mail seja apagado no painel do Supabase
DROP TRIGGER IF EXISTS on_auth_user_deleted ON auth.users;
CREATE TRIGGER on_auth_user_deleted
  BEFORE DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_deleted_auth_user();


-- 2. Função de RPC para o Administrador Master usar na lixeira do Painel
CREATE OR REPLACE FUNCTION public.delete_barber_shop_cascade(target_tenant_id TEXT)
RETURNS BOOLEAN
AS $$
BEGIN
  -- Apenas o administrador master tem permissão
  IF auth.jwt() ->> 'email'::text <> 'gleidmircristino@hotmail.com' THEN
    RAISE EXCEPTION 'Apenas o administrador master pode executar esta ação.';
  END IF;

  -- Deleta os dados de todas as tabelas públicas
  DELETE FROM public.appointments WHERE tenant_id = target_tenant_id;
  DELETE FROM public.clients WHERE tenant_id = target_tenant_id;
  DELETE FROM public.services WHERE tenant_id = target_tenant_id;
  DELETE FROM public.barbers WHERE tenant_id = target_tenant_id;
  DELETE FROM public.barber_shops WHERE tenant_id = target_tenant_id;
  
  -- Deleta o usuário de login na tabela Auth
  DELETE FROM auth.users WHERE email = target_tenant_id;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public;

-- Revoga a execução por usuários anônimos / público
REVOKE EXECUTE ON FUNCTION public.delete_barber_shop_cascade(TEXT) FROM PUBLIC, anon;

-- Permite a execução apenas por usuários autenticados (como você no painel)
GRANT EXECUTE ON FUNCTION public.delete_barber_shop_cascade(TEXT) TO authenticated;


-- 3. Função executada quando um novo usuário se registra no Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.barber_shops (tenant_id, name, subscription_status, subscription_plan)
  VALUES (
    NEW.email,
    UPPER(SPLIT_PART(NEW.email, '@', 1)) || ' SALÃO',
    'expired',
    'mensal'
  )
  ON CONFLICT (tenant_id) DO UPDATE
  SET subscription_status = 'expired';
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public;

-- Revoga a execução pública por segurança (Advisor do Supabase)
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Trigger para automatizar a criação do perfil da barbearia após o cadastro
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- 4. Função de trigger da tabela barber_shops para controle e validação de assinaturas
CREATE OR REPLACE FUNCTION public.check_barber_shop_subscription()
RETURNS TRIGGER AS $$
BEGIN
  -- Para novas inserções: força o status 'expired' (Inativo) e plano mensal padrão
  IF TG_OP = 'INSERT' THEN
    IF (NEW.subscription_status IS DISTINCT FROM 'expired' OR NEW.subscription_plan IS DISTINCT FROM 'mensal' OR NEW.subscription_expires_at IS DISTINCT FROM NULL) THEN
      IF (auth.jwt() ->> 'email'::text) IS DISTINCT FROM 'gleidmircristino@hotmail.com' THEN
        NEW.subscription_status := 'expired';
        NEW.subscription_plan := 'mensal';
        NEW.subscription_expires_at := NULL;
      END IF;
    END IF;
  END IF;

  -- Para atualizações: reverte silenciosamente qualquer tentativa de alteração nas assinaturas
  IF TG_OP = 'UPDATE' THEN
    IF (NEW.subscription_plan IS DISTINCT FROM OLD.subscription_plan OR
        NEW.subscription_status IS DISTINCT FROM OLD.subscription_status OR
        NEW.subscription_expires_at IS DISTINCT FROM OLD.subscription_expires_at) THEN

      IF (auth.jwt() ->> 'email'::text) IS DISTINCT FROM 'gleidmircristino@hotmail.com' THEN
        NEW.subscription_plan := OLD.subscription_plan;
        NEW.subscription_status := OLD.subscription_status;
        NEW.subscription_expires_at := OLD.subscription_expires_at;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public;

-- Revoga execução pública por segurança
REVOKE EXECUTE ON FUNCTION public.check_barber_shop_subscription() FROM PUBLIC, anon, authenticated;

-- Associa o trigger à tabela barber_shops
DROP TRIGGER IF EXISTS trg_check_barber_shop_subscription ON public.barber_shops;
CREATE TRIGGER trg_check_barber_shop_subscription
  BEFORE INSERT OR UPDATE ON public.barber_shops
  FOR EACH ROW EXECUTE FUNCTION public.check_barber_shop_subscription();


-- ====================================================
-- 6. STORAGE: BUCKET clinic-logos E ISOLAMENTO POR TENANT
-- ====================================================
-- Mantém leitura pública (necessária para clientes e prévia no WhatsApp) e
-- restringe envio/edição/exclusão apenas ao dono autenticado de cada tenant.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'clinic-logos',
  'clinic-logos',
  true,
  1048576, -- 1MB máximo por arquivo (fotos comprimidas ficam em ~15-40KB)
  ARRAY['image/webp', 'image/png', 'image/jpeg']
)
ON CONFLICT (id) DO UPDATE
SET
  public = true,
  file_size_limit = 1048576,
  allowed_mime_types = ARRAY['image/webp', 'image/png', 'image/jpeg'];

-- Bucket é PUBLIC: links /object/public/clinic-logos/... carregam direto no WhatsApp e no app.
-- Restringimos SELECT ao próprio tenant autenticado para impedir que listem arquivos de outros salões.
DROP POLICY IF EXISTS "Leitura pública clinic-logos" ON storage.objects;
DROP POLICY IF EXISTS "Leitura próprio tenant clinic-logos" ON storage.objects;
CREATE POLICY "Leitura próprio tenant clinic-logos"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'clinic-logos'
  AND (
    starts_with(name, 'logos/logo_' || regexp_replace(COALESCE(auth.jwt() ->> 'email', ''), '[^a-zA-Z0-9]', '_', 'g') || '.')
    OR starts_with(name, 'avatars/avatar_' || regexp_replace(COALESCE(auth.jwt() ->> 'email', ''), '[^a-zA-Z0-9]', '_', 'g') || '_')
    OR (auth.jwt() ->> 'email') = 'gleidmircristino@hotmail.com'
  )
);

DROP POLICY IF EXISTS "Upload próprio tenant clinic-logos" ON storage.objects;
CREATE POLICY "Upload próprio tenant clinic-logos"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'clinic-logos'
  AND (
    starts_with(name, 'logos/logo_' || regexp_replace(COALESCE(auth.jwt() ->> 'email', ''), '[^a-zA-Z0-9]', '_', 'g') || '.')
    OR starts_with(name, 'avatars/avatar_' || regexp_replace(COALESCE(auth.jwt() ->> 'email', ''), '[^a-zA-Z0-9]', '_', 'g') || '_')
    OR (auth.jwt() ->> 'email') = 'gleidmircristino@hotmail.com'
  )
);

DROP POLICY IF EXISTS "Atualização próprio tenant clinic-logos" ON storage.objects;
CREATE POLICY "Atualização próprio tenant clinic-logos"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'clinic-logos'
  AND (
    starts_with(name, 'logos/logo_' || regexp_replace(COALESCE(auth.jwt() ->> 'email', ''), '[^a-zA-Z0-9]', '_', 'g') || '.')
    OR starts_with(name, 'avatars/avatar_' || regexp_replace(COALESCE(auth.jwt() ->> 'email', ''), '[^a-zA-Z0-9]', '_', 'g') || '_')
    OR (auth.jwt() ->> 'email') = 'gleidmircristino@hotmail.com'
  )
)
WITH CHECK (
  bucket_id = 'clinic-logos'
  AND (
    starts_with(name, 'logos/logo_' || regexp_replace(COALESCE(auth.jwt() ->> 'email', ''), '[^a-zA-Z0-9]', '_', 'g') || '.')
    OR starts_with(name, 'avatars/avatar_' || regexp_replace(COALESCE(auth.jwt() ->> 'email', ''), '[^a-zA-Z0-9]', '_', 'g') || '_')
    OR (auth.jwt() ->> 'email') = 'gleidmircristino@hotmail.com'
  )
);

DROP POLICY IF EXISTS "Exclusão próprio tenant clinic-logos" ON storage.objects;
CREATE POLICY "Exclusão próprio tenant clinic-logos"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'clinic-logos'
  AND (
    starts_with(name, 'logos/logo_' || regexp_replace(COALESCE(auth.jwt() ->> 'email', ''), '[^a-zA-Z0-9]', '_', 'g') || '.')
    OR starts_with(name, 'avatars/avatar_' || regexp_replace(COALESCE(auth.jwt() ->> 'email', ''), '[^a-zA-Z0-9]', '_', 'g') || '_')
    OR (auth.jwt() ->> 'email') = 'gleidmircristino@hotmail.com'
  )
);


-- ====================================================
-- 7. FUNÇÕES RPC SEGURAS PARA CLIENTE (PRIVACIDADE RLS)
-- ====================================================
-- Retorna apenas os horários ocupados (sem nomes ou telefones de outros clientes)
CREATE OR REPLACE FUNCTION public.get_public_occupied_slots(
  target_tenant_id TEXT,
  target_date DATE DEFAULT NULL
)
RETURNS TABLE (
  barber_id TEXT,
  date DATE,
  "time" TEXT,
  duration INTEGER
)
AS $$
BEGIN
  RETURN QUERY
  SELECT
    a.barber_id,
    a.date,
    a."time",
    COALESCE(
      (
        SELECT SUM(s.duration)::INTEGER
        FROM public.services s
        WHERE s.tenant_id = a.tenant_id
          AND (
            s.id = ANY(string_to_array(a.service_id, ','))
            OR s.name = a.service_name
          )
      ),
      30
    ) AS duration
  FROM public.appointments a
  WHERE a.tenant_id = target_tenant_id
    AND a.status <> 'cancelled'
    AND (target_date IS NULL OR a.date = target_date);
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public;

GRANT EXECUTE ON FUNCTION public.get_public_occupied_slots(TEXT, DATE) TO anon, authenticated;

-- Retorna apenas os agendamentos do próprio telefone informado
CREATE OR REPLACE FUNCTION public.get_client_appointments(
  target_tenant_id TEXT,
  target_phone TEXT
)
RETURNS SETOF public.appointments
AS $$
BEGIN
  IF COALESCE(TRIM(target_phone), '') = '' THEN
    RETURN;
  END IF;
  RETURN QUERY
  SELECT *
  FROM public.appointments
  WHERE tenant_id = target_tenant_id
    AND client_phone = target_phone
  ORDER BY date DESC, "time" DESC;
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public;

GRANT EXECUTE ON FUNCTION public.get_client_appointments(TEXT, TEXT) TO anon, authenticated;

-- Cancela um agendamento pendente apenas se pertencer ao telefone e tenant informados
CREATE OR REPLACE FUNCTION public.cancel_client_appointment(
  target_tenant_id TEXT,
  target_phone TEXT,
  target_apt_id TEXT
)
RETURNS BOOLEAN
AS $$
BEGIN
  IF COALESCE(TRIM(target_phone), '') = '' THEN
    RETURN FALSE;
  END IF;
  UPDATE public.appointments
  SET status = 'cancelled'
  WHERE id = target_apt_id
    AND tenant_id = target_tenant_id
    AND client_phone = target_phone
    AND status = 'pending';
  RETURN FOUND;
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public;

GRANT EXECUTE ON FUNCTION public.cancel_client_appointment(TEXT, TEXT, TEXT) TO anon, authenticated;

-- Limpa histórico (exceto realizados) apenas do telefone e tenant informados
CREATE OR REPLACE FUNCTION public.delete_client_appointments_by_phone(
  target_tenant_id TEXT,
  target_phone TEXT
)
RETURNS VOID
AS $$
BEGIN
  IF COALESCE(TRIM(target_phone), '') = '' THEN
    RETURN;
  END IF;
  DELETE FROM public.appointments
  WHERE tenant_id = target_tenant_id
    AND client_phone = target_phone
    AND status <> 'completed';
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public;

GRANT EXECUTE ON FUNCTION public.delete_client_appointments_by_phone(TEXT, TEXT) TO anon, authenticated;

-- Cadastra/recupera cliente sem abrir SELECT público na tabela clients
CREATE OR REPLACE FUNCTION public.upsert_client_public(
  target_id TEXT,
  target_tenant_id TEXT,
  target_name TEXT,
  target_phone TEXT,
  target_email TEXT DEFAULT NULL
)
RETURNS SETOF public.clients
AS $$
DECLARE
  existing_row public.clients%ROWTYPE;
BEGIN
  SELECT * INTO existing_row
  FROM public.clients
  WHERE tenant_id = target_tenant_id
    AND phone = target_phone
  LIMIT 1;

  IF FOUND THEN
    RETURN NEXT existing_row;
    RETURN;
  END IF;

  RETURN QUERY
  INSERT INTO public.clients (id, name, phone, email, registered_at, tenant_id)
  VALUES (target_id, target_name, target_phone, target_email, timezone('utc'::text, now()), target_tenant_id)
  ON CONFLICT (tenant_id, phone) DO UPDATE
    SET name = COALESCE(NULLIF(EXCLUDED.name, ''), public.clients.name)
  RETURNING *;
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public;

GRANT EXECUTE ON FUNCTION public.upsert_client_public(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

-- Impede conflito de horário no banco (mesma profissional OU mesmo cliente em outro profissional)
CREATE OR REPLACE FUNCTION public.prevent_double_booking()
RETURNS TRIGGER
AS $$
DECLARE
  new_start INTEGER;
  new_dur INTEGER;
  new_end INTEGER;
  clean_new_phone TEXT;
  rec RECORD;
  ex_start INTEGER;
  ex_dur INTEGER;
  ex_end INTEGER;
BEGIN
  IF NEW.status = 'cancelled' THEN
    RETURN NEW;
  END IF;

  new_start := (split_part(NEW."time", ':', 1)::INTEGER * 60) + split_part(NEW."time", ':', 2)::INTEGER;
  SELECT COALESCE(SUM(s.duration)::INTEGER, 30) INTO new_dur
  FROM public.services s
  WHERE s.tenant_id = NEW.tenant_id
    AND (s.id = ANY(string_to_array(NEW.service_id, ',')) OR s.name = NEW.service_name);
  new_end := new_start + GREATEST(15, COALESCE(new_dur, 30));
  clean_new_phone := regexp_replace(COALESCE(NEW.client_phone, ''), '\D', '', 'g');

  FOR rec IN
    SELECT a.id, a.barber_id, a.barber_name, a."time", a.service_id, a.service_name, a.status, a.client_phone
    FROM public.appointments a
    WHERE a.tenant_id = NEW.tenant_id
      AND a.date = NEW.date
      AND a.status <> 'cancelled'
      AND a.id <> NEW.id
  LOOP
    ex_start := (split_part(rec."time", ':', 1)::INTEGER * 60) + split_part(rec."time", ':', 2)::INTEGER;
    SELECT COALESCE(SUM(s.duration)::INTEGER, 30) INTO ex_dur
    FROM public.services s
    WHERE s.tenant_id = NEW.tenant_id
      AND (s.id = ANY(string_to_array(rec.service_id, ',')) OR s.name = rec.service_name);
    ex_end := ex_start + GREATEST(15, COALESCE(ex_dur, 30));

    IF new_start < ex_end AND new_end > ex_start THEN
      IF rec.barber_id = NEW.barber_id THEN
        RAISE EXCEPTION 'Este horário conflita com outro agendamento já existente para esta profissional!' USING ERRCODE = 'P0001';
      ELSIF rec.status = 'pending' AND clean_new_phone <> '' AND regexp_replace(COALESCE(rec.client_phone, ''), '\D', '', 'g') = clean_new_phone THEN
        RAISE EXCEPTION 'Você já possui um agendamento às % com % neste horário!', rec."time", rec.barber_name USING ERRCODE = 'P0001';
      END IF;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public;

REVOKE EXECUTE ON FUNCTION public.prevent_double_booking() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_prevent_double_booking ON public.appointments;
CREATE TRIGGER trg_prevent_double_booking
  BEFORE INSERT ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_double_booking();






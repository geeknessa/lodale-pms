--
-- PostgreSQL database dump
--

\restrict kAvBTEHEcwbZULwN3LLmrUMgYyiGbf3FBa3lpxpYFHa7mj4DG4QC4wxwqTIAsoX

-- Dumped from database version 18.4
-- Dumped by pg_dump version 18.4

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: spanr; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA spanr;


--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


--
-- Name: ApplicationStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ApplicationStatus" AS ENUM (
    'SUBMITTED',
    'APPROVED',
    'DECLINED',
    'WITHDRAWN'
);


--
-- Name: ApprovalRequestStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ApprovalRequestStatus" AS ENUM (
    'PENDING',
    'APPROVED_ONCE',
    'GRANTED',
    'DECLINED',
    'EXPIRED',
    'CANCELLED',
    'USED'
);


--
-- Name: ClaimStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ClaimStatus" AS ENUM (
    'UNCLAIMED',
    'CLAIMED',
    'DISPUTED'
);


--
-- Name: DepositSource; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."DepositSource" AS ENUM (
    'FIRST_INVOICE',
    'IMPORT',
    'NONE'
);


--
-- Name: DisputeOutcome; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."DisputeOutcome" AS ENUM (
    'UPHELD_LANDLORD',
    'PARTIAL',
    'UPHELD_TENANT'
);


--
-- Name: EmploymentStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."EmploymentStatus" AS ENUM (
    'EMPLOYED',
    'SELF_EMPLOYED',
    'STUDENT',
    'UNEMPLOYED',
    'RETIRED'
);


--
-- Name: EndingReason; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."EndingReason" AS ENUM (
    'LANDLORD_NOTICE',
    'TENANT_NOTICE',
    'RENEWAL_DECLINED'
);


--
-- Name: FilePurpose; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."FilePurpose" AS ENUM (
    'PROPERTY_PHOTO',
    'OWNERSHIP_DOC',
    'PAYMENT_PROOF',
    'REPAIR_PHOTO',
    'MOVE_OUT_PHOTO',
    'ID_DOCUMENT'
);


--
-- Name: IdVerificationStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."IdVerificationStatus" AS ENUM (
    'NONE',
    'DEMO',
    'VERIFIED',
    'PENDING',
    'REJECTED',
    'verified',
    'unverified'
);


--
-- Name: IncomeRange; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."IncomeRange" AS ENUM (
    'UNDER_500K',
    'FROM_500K_TO_1M',
    'FROM_1M_TO_2_5M',
    'FROM_2_5M_TO_5M',
    'FROM_5M_TO_10M',
    'ABOVE_10M'
);


--
-- Name: InvoiceLinePayee; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."InvoiceLinePayee" AS ENUM (
    'LANDLORD',
    'LODALE'
);


--
-- Name: InvoiceLineType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."InvoiceLineType" AS ENUM (
    'RENT',
    'CAUTION_DEPOSIT',
    'SERVICE_CHARGE',
    'LETTING_FEE',
    'LATE_FEE',
    'OTHER'
);


--
-- Name: InvoiceStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."InvoiceStatus" AS ENUM (
    'ISSUED',
    'PARTIALLY_PAID',
    'PAID',
    'OVERDUE',
    'VOID'
);


--
-- Name: LateFeeType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."LateFeeType" AS ENUM (
    'NONE',
    'FIXED',
    'PERCENT'
);


--
-- Name: ListingStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ListingStatus" AS ENUM (
    'DRAFT',
    'IN_REVIEW',
    'LIVE',
    'PAUSED',
    'LET',
    'REJECTED',
    'TAKEN_DOWN',
    'CHANGES_REQUESTED'
);


--
-- Name: ManagerAccessStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ManagerAccessStatus" AS ENUM (
    'INVITED',
    'ACTIVE',
    'SUSPENDED',
    'REMOVED'
);


--
-- Name: MessageKind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."MessageKind" AS ENUM (
    'USER',
    'SYSTEM'
);


--
-- Name: MoveOutStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."MoveOutStatus" AS ENUM (
    'RECORDED',
    'DISPUTED',
    'RESOLVED'
);


--
-- Name: NinLookupOutcome; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."NinLookupOutcome" AS ENUM (
    'FOUND',
    'NOT_FOUND',
    'UNAVAILABLE'
);


--
-- Name: PaymentAppliesTo; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."PaymentAppliesTo" AS ENUM (
    'ALL',
    'LANDLORD',
    'LODALE'
);


--
-- Name: PaymentFlag; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."PaymentFlag" AS ENUM (
    'OVERPAYMENT',
    'AMOUNT_MISMATCH',
    'DUPLICATE'
);


--
-- Name: PaymentMethod; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."PaymentMethod" AS ENUM (
    'PAYSTACK',
    'TRANSFER'
);


--
-- Name: PaymentStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."PaymentStatus" AS ENUM (
    'INITIATED',
    'SUCCEEDED',
    'FAILED',
    'ABANDONED',
    'SUBMITTED',
    'CONFIRMED',
    'REJECTED'
);


--
-- Name: PortfolioSizeEstimate; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."PortfolioSizeEstimate" AS ENUM (
    'ONE',
    'TWO_TO_FIVE',
    'SIX_TO_TEN',
    'MORE_THAN_TEN'
);


--
-- Name: PropertyReviewStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."PropertyReviewStatus" AS ENUM (
    'NOT_SUBMITTED',
    'IN_REVIEW',
    'APPROVED',
    'REJECTED'
);


--
-- Name: PropertyType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."PropertyType" AS ENUM (
    'SINGLE_HOUSE',
    'APARTMENT_BUILDING',
    'ESTATE',
    'HOSTEL',
    'BOYS_QUARTERS',
    'COMMERCIAL_BUILDING'
);


--
-- Name: PurposeTokenPurpose; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."PurposeTokenPurpose" AS ENUM (
    'VERIFY_EMAIL',
    'RESET_PASSWORD',
    'CHANGE_EMAIL',
    'MANAGER_INVITE',
    'TENANCY_CLAIM'
);


--
-- Name: RenewalStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."RenewalStatus" AS ENUM (
    'OPEN',
    'ACCEPTED',
    'DECLINED',
    'EXPIRED',
    'WITHDRAWN'
);


--
-- Name: RentPeriod; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."RentPeriod" AS ENUM (
    'MONTHLY',
    'QUARTERLY',
    'ANNUAL',
    'BI_ANNUAL'
);


--
-- Name: RepairEventKind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."RepairEventKind" AS ENUM (
    'CREATED',
    'STATUS',
    'NOTE'
);


--
-- Name: RepairPriority; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."RepairPriority" AS ENUM (
    'LOW',
    'NORMAL',
    'URGENT'
);


--
-- Name: RepairStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."RepairStatus" AS ENUM (
    'OPEN',
    'ACKNOWLEDGED',
    'IN_PROGRESS',
    'RESOLVED',
    'CANCELLED',
    'SELF_HANDLED'
);


--
-- Name: ReportOutcome; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ReportOutcome" AS ENUM (
    'NO_ACTION',
    'ACTION_TAKEN'
);


--
-- Name: ReportReason; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ReportReason" AS ENUM (
    'SCAM_OR_FRAUD',
    'MISLEADING',
    'INAPPROPRIATE',
    'HARASSMENT',
    'OTHER'
);


--
-- Name: ReportStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ReportStatus" AS ENUM (
    'OPEN',
    'CLOSED'
);


--
-- Name: ReportTargetType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ReportTargetType" AS ENUM (
    'LISTING',
    'USER'
);


--
-- Name: ReviewFlagOutcome; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ReviewFlagOutcome" AS ENUM (
    'KEEP',
    'HIDE'
);


--
-- Name: ReviewFlagStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ReviewFlagStatus" AS ENUM (
    'PENDING',
    'RESOLVED'
);


--
-- Name: ReviewRole; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ReviewRole" AS ENUM (
    'TENANT',
    'LANDLORD'
);


--
-- Name: Role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Role" AS ENUM (
    'TENANT',
    'LANDLORD',
    'MANAGER',
    'ADMIN'
);


--
-- Name: SavedSearchFrequency; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."SavedSearchFrequency" AS ENUM (
    'INSTANT',
    'DAILY_DIGEST',
    'OFF'
);


--
-- Name: SignupStep; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."SignupStep" AS ENUM (
    'NIN',
    'CONFIRM_NAME',
    'PHONE',
    'DETAILS',
    'LOOKUP_UNAVAILABLE',
    'LIMIT_REACHED',
    'NAME_DISPUTED',
    'COMPLETED'
);


--
-- Name: SupportContextType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."SupportContextType" AS ENUM (
    'TENANCY',
    'INVOICE',
    'LISTING',
    'REPAIR',
    'APPLICATION'
);


--
-- Name: SupportThreadStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."SupportThreadStatus" AS ENUM (
    'OPEN',
    'CLOSED'
);


--
-- Name: TenancySource; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."TenancySource" AS ENUM (
    'MARKETPLACE',
    'IMPORTED'
);


--
-- Name: TenancyStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."TenancyStatus" AS ENUM (
    'OFFERED',
    'SIGNED',
    'ACTIVE',
    'ENDING',
    'ENDED',
    'CANCELLED'
);


--
-- Name: UnitType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."UnitType" AS ENUM (
    'SELF_CONTAIN',
    'MINI_FLAT',
    'FLAT',
    'DUPLEX',
    'BUNGALOW',
    'ROOM',
    'SHOP_OFFICE'
);


--
-- Name: UserStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."UserStatus" AS ENUM (
    'ACTIVE',
    'SUSPENDED',
    'DEACTIVATED',
    'ANONYMISED'
);


--
-- Name: VerificationCaseStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."VerificationCaseStatus" AS ENUM (
    'OPEN',
    'MORE_INFO_REQUESTED',
    'ESCALATED',
    'APPROVED',
    'REJECTED'
);


--
-- Name: VerificationCaseType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."VerificationCaseType" AS ENUM (
    'LOOKUP_FAILED',
    'NAME_CORRECTION',
    'ALTERNATIVE_ID'
);


--
-- Name: VerificationMethod; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."VerificationMethod" AS ENUM (
    'NIN',
    'MANUAL'
);


--
-- Name: ViewingParty; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ViewingParty" AS ENUM (
    'TENANT',
    'LANDLORD'
);


--
-- Name: ViewingStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ViewingStatus" AS ENUM (
    'REQUESTED',
    'CONFIRMED',
    'DECLINED',
    'CANCELLED',
    'DONE'
);


--
-- Name: AppointmentProposalSource; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."AppointmentProposalSource" AS ENUM (
    'STAFF',
    'CUSTOMER'
);


--
-- Name: AppointmentProposalStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."AppointmentProposalStatus" AS ENUM (
    'PENDING',
    'ACCEPTED',
    'DECLINED',
    'WITHDRAWN',
    'EXPIRED',
    'SUPERSEDED'
);


--
-- Name: AuthMethod; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."AuthMethod" AS ENUM (
    'OTP_PHONE',
    'OTP_WHATSAPP',
    'EMAIL_PASSWORD'
);


--
-- Name: ContactChannel; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."ContactChannel" AS ENUM (
    'WHATSAPP',
    'PHONE_CALL',
    'SMS',
    'EMAIL'
);


--
-- Name: CustomerNoteKind; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."CustomerNoteKind" AS ENUM (
    'NOTE',
    'FLAG',
    'FLAG_CLEARED'
);


--
-- Name: HandoverMethod; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."HandoverMethod" AS ENUM (
    'PICKUP',
    'DROP_OFF'
);


--
-- Name: HandoverStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."HandoverStatus" AS ENUM (
    'SCHEDULED',
    'DRIVER_ASSIGNED',
    'EN_ROUTE',
    'ARRIVED',
    'PAYMENT_FAILED',
    'COMPLETED',
    'CANCELLED'
);


--
-- Name: IntakeChannel; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."IntakeChannel" AS ENUM (
    'WALK_IN',
    'APP',
    'WHATSAPP',
    'PHONE',
    'FLEET'
);


--
-- Name: InviteTokenPurpose; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."InviteTokenPurpose" AS ENUM (
    'OWNER_SETUP',
    'STAFF_INVITE',
    'PLATFORM_ADMIN_INVITE',
    'STAFF_PASSWORD_RESET'
);


--
-- Name: InvoiceStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."InvoiceStatus" AS ENUM (
    'DRAFT',
    'ISSUED',
    'PARTIALLY_PAID',
    'PAID',
    'OVERDUE',
    'VOID'
);


--
-- Name: JobItemStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."JobItemStatus" AS ENUM (
    'PENDING_DIAGNOSIS',
    'PENDING_APPROVAL',
    'APPROVED',
    'DECLINED',
    'IN_PROGRESS',
    'COMPLETED'
);


--
-- Name: JobNoteVisibility; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."JobNoteVisibility" AS ENUM (
    'TEAM',
    'MANAGERS_ONLY',
    'DRIVER'
);


--
-- Name: JobStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."JobStatus" AS ENUM (
    'BOOKING_REQUESTED',
    'INTAKE_PENDING',
    'DIAGNOSTIC_IN_PROGRESS',
    'AWAITING_QUOTE',
    'QUOTE_PENDING',
    'QUOTE_EXPIRED',
    'QUOTE_APPROVED',
    'PAYMENT_PENDING',
    'READY_TO_START',
    'IN_PROGRESS',
    'AWAITING_PAYMENT',
    'AWAITING_PICKUP',
    'COMPLETED',
    'CANCELLED'
);


--
-- Name: LeaveStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."LeaveStatus" AS ENUM (
    'PENDING',
    'APPROVED',
    'DECLINED',
    'CANCELLED'
);


--
-- Name: LeaveType; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."LeaveType" AS ENUM (
    'ANNUAL',
    'SICK',
    'FAMILY',
    'OTHER'
);


--
-- Name: ListingStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."ListingStatus" AS ENUM (
    'DRAFT',
    'ACTIVE',
    'RESERVED',
    'SOLD',
    'DELISTED'
);


--
-- Name: LoyaltyRewardType; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."LoyaltyRewardType" AS ENUM (
    'DISCOUNT_PERCENT',
    'DISCOUNT_FIXED',
    'FREE_SERVICE'
);


--
-- Name: LoyaltyTransactionType; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."LoyaltyTransactionType" AS ENUM (
    'EARNED',
    'REDEEMED',
    'EXPIRED',
    'ADJUSTED',
    'REFERRAL_BONUS'
);


--
-- Name: NotificationChannel; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."NotificationChannel" AS ENUM (
    'IN_APP',
    'SMS',
    'WHATSAPP',
    'EMAIL'
);


--
-- Name: NotificationStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."NotificationStatus" AS ENUM (
    'QUEUED',
    'SENT',
    'DELIVERED',
    'FAILED'
);


--
-- Name: PartRequestStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."PartRequestStatus" AS ENUM (
    'REQUESTED',
    'ORDERED',
    'RECEIVED',
    'CANCELLED'
);


--
-- Name: PartSource; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."PartSource" AS ENUM (
    'ON_HAND',
    'TO_BUY'
);


--
-- Name: PaymentMethod; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."PaymentMethod" AS ENUM (
    'CARD',
    'BANK_TRANSFER',
    'MOBILE_MONEY',
    'CASH',
    'STORE_CREDIT'
);


--
-- Name: PaymentPolicy; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."PaymentPolicy" AS ENUM (
    'PAY_BEFORE_WORK',
    'PAY_AT_HANDOVER',
    'WORKSHOP_DISCRETION'
);


--
-- Name: PaymentStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."PaymentStatus" AS ENUM (
    'PENDING',
    'SUCCESS',
    'FAILED',
    'REFUNDED',
    'VOIDED'
);


--
-- Name: PaymentType; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."PaymentType" AS ENUM (
    'DEPOSIT',
    'FULL',
    'BALANCE',
    'REFUND'
);


--
-- Name: PhotoContext; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."PhotoContext" AS ENUM (
    'INTAKE_CONDITION',
    'DIAGNOSTIC_FINDING',
    'WORK_PROGRESS',
    'COMPLETION',
    'HANDOVER_CONDITION'
);


--
-- Name: PlatformAdminRole; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."PlatformAdminRole" AS ENUM (
    'SUPER_ADMIN',
    'ADMIN'
);


--
-- Name: QuoteStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."QuoteStatus" AS ENUM (
    'PENDING',
    'APPROVED',
    'PARTIALLY_APPROVED',
    'DECLINED',
    'EXPIRED',
    'CHANGES_REQUESTED'
);


--
-- Name: QuoteType; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."QuoteType" AS ENUM (
    'ORIGINAL',
    'SUPPLEMENTARY'
);


--
-- Name: ReferralStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."ReferralStatus" AS ENUM (
    'PENDING',
    'BONUS_AWARDED',
    'EXPIRED'
);


--
-- Name: RelationshipSource; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."RelationshipSource" AS ENUM (
    'WALK_IN',
    'WEBSITE_REQUEST',
    'APP_REQUEST',
    'INVITE_LINK',
    'REFERRAL',
    'MIGRATED'
);


--
-- Name: RelationshipStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."RelationshipStatus" AS ENUM (
    'REQUESTED',
    'ACTIVE',
    'DECLINED',
    'LEFT',
    'BLOCKED',
    'ARCHIVED'
);


--
-- Name: ReservationStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."ReservationStatus" AS ENUM (
    'PENDING',
    'CONFIRMED',
    'EXPIRED',
    'CANCELLED',
    'CONVERTED'
);


--
-- Name: ReturnMethod; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."ReturnMethod" AS ENUM (
    'WORKSHOP_PICKUP',
    'DELIVERY'
);


--
-- Name: SalesActivityKind; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."SalesActivityKind" AS ENUM (
    'NOTE',
    'CALL',
    'WHATSAPP',
    'VIEWING',
    'STAGE',
    'ASSIGNED',
    'FOLLOW_UP',
    'RESERVATION'
);


--
-- Name: SalesDepositKind; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."SalesDepositKind" AS ENUM (
    'DEPOSIT',
    'REFUND'
);


--
-- Name: SalesLeadKind; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."SalesLeadKind" AS ENUM (
    'RESERVATION',
    'FINANCING',
    'TRADE_IN'
);


--
-- Name: SalesLeadStage; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."SalesLeadStage" AS ENUM (
    'NEW',
    'ADVISOR_ASSIGNED',
    'VALUATION_BOOKED',
    'AWAITING_DEPOSIT',
    'DEPOSIT_PAID',
    'SALE_AGREED',
    'LOST'
);


--
-- Name: ShiftKind; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."ShiftKind" AS ENUM (
    'WORK',
    'OFF',
    'LEAVE'
);


--
-- Name: StaffRole; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."StaffRole" AS ENUM (
    'OWNER',
    'OPS_MANAGER',
    'FRONT_DESK',
    'TECHNICIAN',
    'SALES_ADVISOR',
    'DRIVER'
);


--
-- Name: TripLeg; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."TripLeg" AS ENUM (
    'COLLECT',
    'RETURN'
);


--
-- Name: TripProblem; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."TripProblem" AS ENUM (
    'CUSTOMER_NOT_HOME',
    'CAR_NOT_READY',
    'CUSTOMER_REFUSED',
    'WRONG_ADDRESS',
    'VEHICLE_ISSUE',
    'OTHER'
);


--
-- Name: TripStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."TripStatus" AS ENUM (
    'UNASSIGNED',
    'ASSIGNED',
    'EN_ROUTE',
    'ARRIVED',
    'COLLECTED',
    'DELIVERED',
    'FAILED',
    'CANCELLED'
);


--
-- Name: UserType; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."UserType" AS ENUM (
    'CUSTOMER',
    'WORKSHOP_STAFF',
    'PLATFORM_ADMIN'
);


--
-- Name: WorkshopLeadStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."WorkshopLeadStatus" AS ENUM (
    'NEW',
    'VERIFYING',
    'APPROVED',
    'REJECTED'
);


--
-- Name: WorkshopModule; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."WorkshopModule" AS ENUM (
    'SALES',
    'DELIVERY',
    'MULTIBRANCH',
    'FLEET'
);


--
-- Name: WorkshopOnboardingStatus; Type: TYPE; Schema: spanr; Owner: -
--

CREATE TYPE spanr."WorkshopOnboardingStatus" AS ENUM (
    'SETTING_UP',
    'ACTIVE',
    'SUSPENDED',
    'CLOSED'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: _prisma_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public._prisma_migrations (
    id character varying(36) NOT NULL,
    checksum character varying(64) NOT NULL,
    finished_at timestamp with time zone,
    migration_name character varying(255) NOT NULL,
    logs text,
    rolled_back_at timestamp with time zone,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    applied_steps_count integer DEFAULT 0 NOT NULL
);


--
-- Name: applications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.applications (
    id text NOT NULL,
    listing_id text NOT NULL,
    tenant_id text NOT NULL,
    landlord_id text NOT NULL,
    status public."ApplicationStatus" DEFAULT 'SUBMITTED'::public."ApplicationStatus" NOT NULL,
    note text,
    consent_at timestamp(3) with time zone NOT NULL,
    record_shared_at timestamp(3) with time zone NOT NULL,
    decision_reason text,
    decided_at timestamp(3) with time zone,
    decided_by_id text,
    withdrawn_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL,
    profile_snapshot jsonb,
    shortlisted_at timestamp(3) with time zone,
    shortlisted_by_id text,
    recommended_at timestamp(3) with time zone,
    recommended_by_id text,
    recommendation_note text,
    CONSTRAINT applications_note_length CHECK (((note IS NULL) OR (char_length(note) <= 1000))),
    CONSTRAINT applications_reason_length CHECK (((decision_reason IS NULL) OR (char_length(decision_reason) <= 500)))
);


--
-- Name: approval_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.approval_requests (
    id text NOT NULL,
    manager_access_id text NOT NULL,
    landlord_id text NOT NULL,
    manager_user_id text NOT NULL,
    permission_key text NOT NULL,
    action text NOT NULL,
    target_type text NOT NULL,
    target_id text NOT NULL,
    target_label text,
    amount_kobo bigint,
    note text,
    status public."ApprovalRequestStatus" DEFAULT 'PENDING'::public."ApprovalRequestStatus" NOT NULL,
    decision_reason text,
    decided_at timestamp(3) with time zone,
    decided_by_id text,
    expires_at timestamp(3) with time zone NOT NULL,
    approved_once_expires_at timestamp(3) with time zone,
    used_at timestamp(3) with time zone,
    cancelled_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL
);


--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_logs (
    id text NOT NULL,
    actor_id text,
    action text NOT NULL,
    entity text,
    entity_id text,
    metadata jsonb,
    ip text,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    on_behalf_of_id text,
    manager_access_id text
);


--
-- Name: chat_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_messages (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    sender_id text NOT NULL,
    receiver_id text NOT NULL,
    property_id text,
    message text NOT NULL,
    is_read boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: conversation_reads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conversation_reads (
    conversation_id text NOT NULL,
    user_id text NOT NULL,
    last_read_at timestamp(3) with time zone NOT NULL
);


--
-- Name: conversations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conversations (
    id text NOT NULL,
    listing_id text,
    tenant_id text NOT NULL,
    landlord_id text NOT NULL,
    last_message_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL,
    tenancy_id text
);


--
-- Name: files; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.files (
    id text NOT NULL,
    owner_id text NOT NULL,
    purpose public."FilePurpose" NOT NULL,
    mime text NOT NULL,
    size integer NOT NULL,
    storage_key text NOT NULL,
    width integer,
    height integer,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    phash text
);


--
-- Name: idempotency_keys; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.idempotency_keys (
    id text NOT NULL,
    user_id text NOT NULL,
    key text NOT NULL,
    route text NOT NULL,
    response_status integer NOT NULL,
    response_body jsonb NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: invoice_lines; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.invoice_lines (
    id text NOT NULL,
    invoice_id text NOT NULL,
    type public."InvoiceLineType" NOT NULL,
    description text NOT NULL,
    amount_kobo bigint NOT NULL,
    payee public."InvoiceLinePayee" NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT invoice_lines_amount_positive CHECK ((amount_kobo > 0))
);


--
-- Name: invoice_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.invoice_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: invoices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.invoices (
    id text NOT NULL,
    tenancy_id text NOT NULL,
    number text NOT NULL,
    issue_date date NOT NULL,
    due_date date NOT NULL,
    status public."InvoiceStatus" DEFAULT 'ISSUED'::public."InvoiceStatus" NOT NULL,
    total_kobo bigint NOT NULL,
    paid_landlord_kobo bigint DEFAULT 0 NOT NULL,
    paid_lodale_kobo bigint DEFAULT 0 NOT NULL,
    flagged_overpayment_kobo bigint DEFAULT 0 NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL,
    period_start date
);


--
-- Name: landlord_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.landlord_profiles (
    user_id text NOT NULL,
    address text DEFAULT ''::text NOT NULL,
    city text DEFAULT ''::text NOT NULL,
    state text DEFAULT ''::text NOT NULL,
    business_name text,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    business_type character varying(100),
    tax_id character varying(100),
    bank_name character varying(150),
    bank_account_number character varying(50),
    bank_account_name character varying(150),
    total_properties_managed integer DEFAULT 0,
    years_in_business integer,
    professional_license character varying(100),
    website_url text,
    bio text,
    gender character varying(50),
    date_of_birth date,
    location character varying(255),
    postal_code character varying(50)
);


--
-- Name: leases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.leases (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    tenancy_id text DEFAULT ''::text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    rent_kobo bigint DEFAULT 0 NOT NULL,
    period public."RentPeriod" DEFAULT 'ANNUAL'::public."RentPeriod" NOT NULL,
    periods_upfront integer DEFAULT 1 NOT NULL,
    caution_deposit_kobo bigint DEFAULT 0 NOT NULL,
    service_charge_kobo bigint DEFAULT 0 NOT NULL,
    late_fee_type public."LateFeeType" DEFAULT 'NONE'::public."LateFeeType" NOT NULL,
    late_fee_value bigint,
    late_fee_grace_days integer,
    rules_text text,
    terms_hash text DEFAULT ''::text NOT NULL,
    tenant_signed_at timestamp(3) with time zone,
    tenant_signed_ip text,
    tenant_signed_name text,
    landlord_signed_at timestamp(3) with time zone,
    landlord_signed_ip text,
    landlord_signed_name text,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    ends_on date,
    starts_on date,
    letting_fee_bps integer DEFAULT 250 NOT NULL,
    landlord_signed_by_id text,
    landlord_signed_on_behalf_of_id text,
    landlord_signed_by_label text,
    property_id text,
    tenant_id text,
    landlord_id text,
    application_id text,
    start_date date,
    end_date date,
    rent_amount numeric(20,2),
    rent_period character varying(20),
    security_deposit numeric(20,2) DEFAULT 0.00,
    custom_clauses text,
    include_pets boolean DEFAULT false,
    include_smoking boolean DEFAULT false,
    include_late_fee boolean DEFAULT false,
    status character varying(50) DEFAULT 'draft'::character varying,
    tenant_signature_ip character varying(50),
    landlord_signature_ip character varying(50),
    CONSTRAINT leases_caution_deposit_non_negative CHECK ((caution_deposit_kobo >= 0)),
    CONSTRAINT leases_periods_upfront_positive CHECK ((periods_upfront > 0)),
    CONSTRAINT leases_rent_non_negative CHECK ((rent_kobo >= 0)),
    CONSTRAINT leases_service_charge_non_negative CHECK ((service_charge_kobo >= 0))
);


--
-- Name: listing_approval_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.listing_approval_queue (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    property_id text NOT NULL,
    submitted_by text,
    queue_status character varying(50) DEFAULT 'queued'::character varying,
    rejection_reason text,
    submitted_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    reviewed_at timestamp with time zone
);


--
-- Name: listing_false_alarms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.listing_false_alarms (
    id text NOT NULL,
    listing_id text NOT NULL,
    rule text NOT NULL,
    admin_id text NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: listing_views; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.listing_views (
    listing_id text NOT NULL,
    viewer_key text NOT NULL,
    day date NOT NULL
);


--
-- Name: listings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.listings (
    id text NOT NULL,
    unit_id text NOT NULL,
    landlord_id text NOT NULL,
    status public."ListingStatus" DEFAULT 'DRAFT'::public."ListingStatus" NOT NULL,
    rent_kobo bigint NOT NULL,
    period public."RentPeriod" NOT NULL,
    annual_rent_kobo bigint NOT NULL,
    description text NOT NULL,
    available_from date,
    requires_guarantor boolean DEFAULT false NOT NULL,
    min_income_range public."IncomeRange",
    submitted_at timestamp(3) with time zone,
    published_at timestamp(3) with time zone,
    reviewed_at timestamp(3) with time zone,
    reviewed_by_id text,
    rejection_reason text,
    view_count integer DEFAULT 0 NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL,
    takedown_reason text,
    taken_down_at timestamp(3) with time zone,
    auto_approved boolean DEFAULT false NOT NULL,
    featured boolean DEFAULT false NOT NULL,
    review_notes text,
    review_reasons jsonb,
    spot_checked_at timestamp(3) with time zone,
    spot_checked_by_id text,
    CONSTRAINT listings_description_length CHECK ((char_length(description) <= 4000)),
    CONSTRAINT listings_rent_positive CHECK (((rent_kobo > 0) AND (annual_rent_kobo > 0)))
);


--
-- Name: maintenance_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.maintenance_requests (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    property_id text NOT NULL,
    tenant_id text NOT NULL,
    lease_id text,
    reported_by text,
    title character varying(255) NOT NULL,
    description text NOT NULL,
    priority character varying(30) DEFAULT 'medium'::character varying,
    status character varying(50) DEFAULT 'pending'::character varying,
    notes text,
    tenant_handled boolean DEFAULT false,
    actual_cost numeric(15,2),
    estimated_cost numeric(15,2),
    resolved_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: manager_access; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.manager_access (
    id text NOT NULL,
    landlord_id text NOT NULL,
    manager_user_id text,
    invited_email text NOT NULL,
    status public."ManagerAccessStatus" DEFAULT 'INVITED'::public."ManagerAccessStatus" NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL,
    invite_token_jti text,
    invitee_name text,
    can_edit_properties boolean DEFAULT true NOT NULL,
    can_publish_listings boolean DEFAULT false NOT NULL,
    can_review_applications boolean DEFAULT true NOT NULL,
    can_decide_applications boolean DEFAULT false NOT NULL,
    can_manage_repairs boolean DEFAULT true NOT NULL,
    can_manage_invoices boolean DEFAULT true NOT NULL,
    can_view_finances boolean DEFAULT false NOT NULL,
    can_create_leases boolean DEFAULT true NOT NULL,
    can_sign_leases boolean DEFAULT false NOT NULL,
    can_start_end_tenancies boolean DEFAULT false NOT NULL,
    repair_cost_limit_kobo bigint,
    lease_sign_statement text,
    lease_sign_consented_at timestamp(3) with time zone,
    lease_sign_consented_by_id text,
    accepted_at timestamp(3) with time zone,
    last_active_at timestamp(3) with time zone,
    suspended_at timestamp(3) with time zone,
    removed_at timestamp(3) with time zone
);


--
-- Name: manager_property_scopes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.manager_property_scopes (
    id text NOT NULL,
    manager_access_id text NOT NULL,
    property_id text NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.messages (
    id text NOT NULL,
    conversation_id text NOT NULL,
    sender_id text,
    kind public."MessageKind" DEFAULT 'USER'::public."MessageKind" NOT NULL,
    body text NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT messages_body_length CHECK (((char_length(body) >= 1) AND (char_length(body) <= 2000)))
);


--
-- Name: move_out_deductions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.move_out_deductions (
    id text NOT NULL,
    record_id text NOT NULL,
    item text NOT NULL,
    amount_kobo bigint NOT NULL,
    "position" integer NOT NULL
);


--
-- Name: move_out_photos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.move_out_photos (
    id text NOT NULL,
    record_id text NOT NULL,
    file_id text NOT NULL,
    "position" integer NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: move_out_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.move_out_records (
    id text NOT NULL,
    tenancy_id text NOT NULL,
    recorded_by_id text NOT NULL,
    on_behalf_of_id text,
    moved_out_on date NOT NULL,
    checklist jsonb NOT NULL,
    note text,
    deposit_held_kobo bigint NOT NULL,
    deposit_source public."DepositSource" NOT NULL,
    deductions_kobo bigint NOT NULL,
    deposit_returned_kobo bigint NOT NULL,
    outstanding_kobo bigint NOT NULL,
    status public."MoveOutStatus" DEFAULT 'RECORDED'::public."MoveOutStatus" NOT NULL,
    dispute_note text,
    disputed_at timestamp(3) with time zone,
    outcome public."DisputeOutcome",
    outcome_note text,
    resolved_by_id text,
    resolved_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL
);


--
-- Name: nin_lookup_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.nin_lookup_logs (
    id text NOT NULL,
    attempt_id text,
    ip_hash text NOT NULL,
    outcome public."NinLookupOutcome" NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    user_id text NOT NULL,
    type text NOT NULL,
    title text NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    link text DEFAULT ''::text NOT NULL,
    read_at timestamp(3) with time zone,
    group_key text,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    landlord_id text,
    message text,
    reference_type character varying(50),
    reference_id text,
    is_read boolean DEFAULT false
);


--
-- Name: payment_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payment_events (
    id text NOT NULL,
    provider text NOT NULL,
    event_id text NOT NULL,
    type text NOT NULL,
    raw jsonb NOT NULL,
    signature_valid boolean NOT NULL,
    processed_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payments (
    id text NOT NULL,
    invoice_id text NOT NULL,
    method public."PaymentMethod" NOT NULL,
    applies_to public."PaymentAppliesTo" DEFAULT 'ALL'::public."PaymentAppliesTo" NOT NULL,
    amount_kobo bigint NOT NULL,
    processing_fee_kobo bigint DEFAULT 0 NOT NULL,
    status public."PaymentStatus" NOT NULL,
    reference text NOT NULL,
    gateway_reference text,
    idempotency_key text,
    proof_file_id text,
    transfer_reference text,
    confirmed_by_id text,
    confirmed_at timestamp(3) with time zone,
    reject_reason text,
    flag public."PaymentFlag",
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL,
    platform_fee_bps integer DEFAULT 0 NOT NULL,
    platform_fee_kobo bigint DEFAULT 0 NOT NULL,
    CONSTRAINT payments_amount_positive CHECK ((amount_kobo > 0))
);


--
-- Name: payout_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payout_accounts (
    id text NOT NULL,
    landlord_id text NOT NULL,
    bank_code text NOT NULL,
    bank_name text NOT NULL,
    account_number text NOT NULL,
    resolved_account_name text NOT NULL,
    name_match boolean NOT NULL,
    provider_subaccount_code text,
    verified_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL,
    checked_name text
);


--
-- Name: properties; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.properties (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    landlord_id text NOT NULL,
    title text NOT NULL,
    type public."PropertyType" DEFAULT 'SINGLE_HOUSE'::public."PropertyType" NOT NULL,
    address text DEFAULT ''::text NOT NULL,
    city text NOT NULL,
    state text NOT NULL,
    lat double precision,
    lng double precision,
    amenities text[],
    rules text,
    ownership_doc_file_id text,
    first_review_status public."PropertyReviewStatus" DEFAULT 'NOT_SUBMITTED'::public."PropertyReviewStatus" NOT NULL,
    archived_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    amenities_answered boolean DEFAULT false NOT NULL,
    completed_at timestamp(3) with time zone,
    description text,
    draft_notice_sent_at timestamp(3) with time zone,
    draft_step integer,
    legacy_amenities text[] DEFAULT ARRAY[]::text[],
    lga text,
    slug character varying(255),
    address_line1 character varying(255),
    property_type text,
    bedrooms integer DEFAULT 0,
    bathrooms integer DEFAULT 0,
    rent_amount numeric(20,2) DEFAULT 0.00 NOT NULL,
    rent_period character varying(20) DEFAULT 'annually'::character varying,
    status character varying(50) DEFAULT 'pending_review'::character varying,
    cover_image text,
    ownership_doc text,
    ownership_doc_url text,
    ownership_doc_type text,
    house_rules text,
    images text,
    latitude numeric(10,7),
    longitude numeric(10,7),
    is_occupied boolean DEFAULT false,
    tenant_name character varying(255),
    tenant_contact character varying(255),
    lease_start_date date,
    available_from date,
    is_deleted boolean DEFAULT false,
    deleted_at timestamp with time zone,
    deletion_reason text,
    restoration_fee_amount numeric(15,2),
    restoration_fee_status character varying(50) DEFAULT 'none'::character varying,
    minimum_income_required text,
    employment_requirement text,
    requires_guarantor boolean DEFAULT true,
    auto_approve_at timestamp with time zone,
    verification_score numeric,
    approval_type character varying(20),
    risk_level character varying(20),
    verification_results jsonb,
    approved_at timestamp with time zone
);


--
-- Name: property_amenities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.property_amenities (
    property_id text NOT NULL,
    amenity character varying(100) NOT NULL
);


--
-- Name: property_applications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.property_applications (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    property_id text NOT NULL,
    tenant_id text NOT NULL,
    status character varying(50) DEFAULT 'pending'::character varying,
    notes text,
    rejection_reason text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: property_blocks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.property_blocks (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    property_id text NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: property_inspections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.property_inspections (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    application_id text,
    property_id text NOT NULL,
    tenant_id text NOT NULL,
    landlord_id text NOT NULL,
    date date NOT NULL,
    "time" character varying(20) NOT NULL,
    location text,
    notes text,
    status character varying(50) DEFAULT 'Scheduled'::character varying,
    created_by character varying(50) DEFAULT 'landlord'::character varying,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: property_photos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.property_photos (
    property_id text NOT NULL,
    file_id text NOT NULL,
    "position" integer NOT NULL
);


--
-- Name: property_units; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.property_units (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    property_id text NOT NULL,
    block_id text,
    unit_name character varying(100) NOT NULL,
    bedrooms smallint DEFAULT 1 NOT NULL,
    bathrooms smallint DEFAULT 1 NOT NULL,
    rent_amount numeric(20,2) DEFAULT 0.00 NOT NULL,
    rent_period character varying(20) DEFAULT 'annually'::character varying NOT NULL,
    status character varying(30) DEFAULT 'vacant'::character varying NOT NULL,
    description text,
    amenities text,
    rules text,
    images text[] DEFAULT '{}'::text[],
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: purpose_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.purpose_tokens (
    jti text NOT NULL,
    user_id text NOT NULL,
    purpose public."PurposeTokenPurpose" NOT NULL,
    payload jsonb,
    expires_at timestamp(3) with time zone NOT NULL,
    used_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: ratings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ratings (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    rater_id text NOT NULL,
    ratee_id text NOT NULL,
    rating_type character varying(30) NOT NULL,
    property_id text,
    lease_id text,
    rating numeric(2,1) NOT NULL,
    comment text,
    would_recommend boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ratings_rating_check CHECK (((rating >= 1.0) AND (rating <= 5.0))),
    CONSTRAINT ratings_rating_type_check CHECK (((rating_type)::text = ANY ((ARRAY['landlord_rates_tenant'::character varying, 'tenant_rates_landlord'::character varying])::text[])))
);


--
-- Name: receipt_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.receipt_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: receipts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.receipts (
    id text NOT NULL,
    payment_id text NOT NULL,
    number text NOT NULL,
    issued_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: refresh_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.refresh_tokens (
    id text NOT NULL,
    user_id text NOT NULL,
    token_hash text NOT NULL,
    expires_at timestamp(3) with time zone NOT NULL,
    revoked_at timestamp(3) with time zone,
    replaced_by_id text,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    user_agent text,
    ip text
);


--
-- Name: reminder_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reminder_logs (
    id text NOT NULL,
    invoice_id text NOT NULL,
    offset_days integer NOT NULL,
    sent_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: renewal_offers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.renewal_offers (
    id text NOT NULL,
    tenancy_id text NOT NULL,
    status public."RenewalStatus" DEFAULT 'OPEN'::public."RenewalStatus" NOT NULL,
    rent_kobo bigint NOT NULL,
    period public."RentPeriod" NOT NULL,
    periods_upfront integer NOT NULL,
    service_charge_kobo bigint DEFAULT 0 NOT NULL,
    late_fee_type public."LateFeeType" DEFAULT 'NONE'::public."LateFeeType" NOT NULL,
    late_fee_value bigint,
    late_fee_grace_days integer,
    rules_text text,
    start_date date NOT NULL,
    end_date date NOT NULL,
    terms_hash text NOT NULL,
    respond_by timestamp(3) with time zone NOT NULL,
    created_by_id text NOT NULL,
    on_behalf_of_id text,
    tenant_signed_at timestamp(3) with time zone,
    tenant_signed_ip text,
    tenant_signed_name text,
    landlord_signed_at timestamp(3) with time zone,
    landlord_signed_ip text,
    landlord_signed_name text,
    closed_at timestamp(3) with time zone,
    lease_id text,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL,
    landlord_signed_by_id text,
    landlord_signed_on_behalf_of_id text
);


--
-- Name: renewal_prompt_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.renewal_prompt_logs (
    id text NOT NULL,
    tenancy_id text NOT NULL,
    offset_days integer NOT NULL,
    end_date date NOT NULL,
    sent_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: rent_invoices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rent_invoices (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    lease_id text,
    application_id text,
    property_id text,
    tenant_id text,
    landlord_id text,
    invoice_number character varying(100),
    amount numeric(20,2) NOT NULL,
    subtotal numeric(20,2),
    lodale_fee numeric(20,2),
    grand_total numeric(20,2),
    due_date date NOT NULL,
    issue_date date DEFAULT CURRENT_DATE,
    status character varying(50) DEFAULT 'unpaid'::character varying,
    billing_period_start date,
    billing_period_end date,
    bank_name character varying(150),
    bank_account_number character varying(100),
    bank_account_name character varying(150),
    items jsonb DEFAULT '[]'::jsonb,
    notes text,
    payment_reference character varying(150),
    payment_proof_url text,
    paid_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: rent_payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rent_payments (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    invoice_id text,
    lease_id text,
    application_id text,
    property_id text,
    tenant_id text,
    amount numeric(20,2) NOT NULL,
    payment_date date DEFAULT CURRENT_DATE NOT NULL,
    payment_method character varying(50) NOT NULL,
    reference_number character varying(100),
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: repair_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.repair_events (
    id text NOT NULL,
    repair_id text NOT NULL,
    actor_id text NOT NULL,
    on_behalf_of_id text,
    kind public."RepairEventKind" NOT NULL,
    from_status public."RepairStatus",
    to_status public."RepairStatus",
    note text,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: repair_photos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.repair_photos (
    id text NOT NULL,
    repair_id text NOT NULL,
    file_id text NOT NULL,
    "position" integer NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: repair_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.repair_requests (
    id text NOT NULL,
    tenancy_id text NOT NULL,
    tenant_id text NOT NULL,
    title text NOT NULL,
    description text NOT NULL,
    priority public."RepairPriority" DEFAULT 'NORMAL'::public."RepairPriority" NOT NULL,
    status public."RepairStatus" DEFAULT 'OPEN'::public."RepairStatus" NOT NULL,
    first_response_at timestamp(3) with time zone,
    resolved_at timestamp(3) with time zone,
    reopened_at timestamp(3) with time zone,
    fixed_on date,
    cost_kobo bigint,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL
);


--
-- Name: reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reports (
    id text NOT NULL,
    reporter_id text NOT NULL,
    target_type public."ReportTargetType" NOT NULL,
    listing_id text,
    target_user_id text,
    reason public."ReportReason" NOT NULL,
    details text,
    status public."ReportStatus" DEFAULT 'OPEN'::public."ReportStatus" NOT NULL,
    outcome public."ReportOutcome",
    close_note text,
    closed_by_id text,
    closed_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL,
    action_audit_id text,
    CONSTRAINT reports_target_matches_type CHECK ((((target_type = 'LISTING'::public."ReportTargetType") AND (listing_id IS NOT NULL) AND (target_user_id IS NULL)) OR ((target_type = 'USER'::public."ReportTargetType") AND (target_user_id IS NOT NULL) AND (listing_id IS NULL))))
);


--
-- Name: review_flags; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.review_flags (
    id text NOT NULL,
    review_id text NOT NULL,
    flagger_id text NOT NULL,
    reason text NOT NULL,
    status public."ReviewFlagStatus" DEFAULT 'PENDING'::public."ReviewFlagStatus" NOT NULL,
    outcome public."ReviewFlagOutcome",
    note text,
    decided_by_id text,
    decided_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL
);


--
-- Name: reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reviews (
    id text NOT NULL,
    tenancy_id text NOT NULL,
    author_id text NOT NULL,
    subject_id text NOT NULL,
    author_role public."ReviewRole" NOT NULL,
    punctuality integer,
    property_condition integer,
    responsiveness integer,
    deposit_fairness integer,
    listing_accuracy integer,
    would_rent_again boolean NOT NULL,
    comment text,
    revealed_at timestamp(3) with time zone,
    is_hidden boolean DEFAULT false NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL
);


--
-- Name: saved_listings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saved_listings (
    user_id text NOT NULL,
    listing_id text NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    note character varying(500),
    previous_annual_rent_kobo bigint,
    previous_caution_deposit_kobo bigint,
    previous_service_charge_kobo bigint,
    price_changed_at timestamp(3) with time zone,
    saved_annual_rent_kobo bigint,
    saved_caution_deposit_kobo bigint,
    saved_service_charge_kobo bigint,
    unavailable_notified_at timestamp(3) with time zone
);


--
-- Name: saved_properties; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saved_properties (
    user_id text NOT NULL,
    property_id text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: saved_search_matches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saved_search_matches (
    saved_search_id text NOT NULL,
    listing_id text NOT NULL,
    matched_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    notified_at timestamp(3) with time zone
);


--
-- Name: saved_searches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saved_searches (
    id text NOT NULL,
    user_id text NOT NULL,
    name character varying(80) NOT NULL,
    filters jsonb DEFAULT '{}'::jsonb NOT NULL,
    frequency public."SavedSearchFrequency" DEFAULT 'INSTANT'::public."SavedSearchFrequency" NOT NULL,
    paused_at timestamp(3) with time zone,
    pause_reason character varying(40),
    pause_notice_sent_at timestamp(3) with time zone,
    last_active_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    last_viewed_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    last_digest_date date,
    action_token text NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL
);


--
-- Name: settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.settings (
    key text NOT NULL,
    value jsonb NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL
);


--
-- Name: signup_attempts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.signup_attempts (
    id text NOT NULL,
    token_hash text NOT NULL,
    role public."Role" NOT NULL,
    step public."SignupStep" DEFAULT 'NIN'::public."SignupStep" NOT NULL,
    user_id text,
    nin_ciphertext text,
    nin_hash text,
    nin_last4 text,
    first_name text,
    last_name text,
    alternative_id boolean DEFAULT false NOT NULL,
    method public."VerificationMethod" DEFAULT 'NIN'::public."VerificationMethod" NOT NULL,
    extra_lookups integer DEFAULT 0 NOT NULL,
    phone text,
    phone_verified_at timestamp(3) with time zone,
    otp_hash text,
    otp_expires_at timestamp(3) with time zone,
    otp_tries integer DEFAULT 0 NOT NULL,
    otp_sends integer DEFAULT 0 NOT NULL,
    otp_sent_at timestamp(3) with time zone,
    notify_email text,
    resume_token_hash text,
    resume_sent_at timestamp(3) with time zone,
    ip_hash text,
    completed_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL,
    invite_access_id text
);


--
-- Name: support_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.support_messages (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    thread_id text DEFAULT ''::text NOT NULL,
    author_id text DEFAULT ''::text NOT NULL,
    from_support boolean DEFAULT false NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    user_id text,
    sender_role character varying(50),
    message text,
    is_read boolean DEFAULT false
);


--
-- Name: support_threads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.support_threads (
    id text NOT NULL,
    user_id text NOT NULL,
    subject text NOT NULL,
    status public."SupportThreadStatus" DEFAULT 'OPEN'::public."SupportThreadStatus" NOT NULL,
    context_type public."SupportContextType",
    context_id text,
    last_message_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    closed_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL
);


--
-- Name: tenancies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tenancies (
    id text NOT NULL,
    unit_id text NOT NULL,
    listing_id text,
    application_id text,
    landlord_id text NOT NULL,
    tenant_id text,
    source public."TenancySource" DEFAULT 'MARKETPLACE'::public."TenancySource" NOT NULL,
    status public."TenancyStatus" DEFAULT 'OFFERED'::public."TenancyStatus" NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    offer_expires_at timestamp(3) with time zone,
    cancelled_at timestamp(3) with time zone,
    cancelled_by_id text,
    cancel_reason text,
    move_in_date date,
    move_in_confirmed_by_id text,
    activated_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL,
    claim_status public."ClaimStatus" DEFAULT 'UNCLAIMED'::public."ClaimStatus" NOT NULL,
    claim_token_jti text,
    claimed_at timestamp(3) with time zone,
    dispute_note text,
    imported_tenant_email text,
    imported_tenant_first_name text,
    imported_tenant_last_name text,
    imported_tenant_phone text,
    ended_at timestamp(3) with time zone,
    ending_reason public."EndingReason",
    move_out_date date,
    notice_given_at timestamp(3) with time zone,
    notice_given_by_id text,
    notice_note text,
    review_window_closes_at timestamp(3) with time zone,
    CONSTRAINT tenancies_date_order CHECK ((end_date > start_date))
);


--
-- Name: tenant_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tenant_profiles (
    user_id text NOT NULL,
    occupation text DEFAULT ''::text NOT NULL,
    employment_status public."EmploymentStatus" DEFAULT 'EMPLOYED'::public."EmploymentStatus" NOT NULL,
    employer text,
    income_range public."IncomeRange" DEFAULT 'UNDER_500K'::public."IncomeRange" NOT NULL,
    guarantor_name text,
    guarantor_phone text,
    guarantor_email text,
    guarantor_relationship text,
    emergency_name text DEFAULT ''::text NOT NULL,
    emergency_phone text DEFAULT ''::text NOT NULL,
    emergency_relationship text DEFAULT ''::text NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    date_of_birth date,
    nationality character varying(100),
    employer_name character varying(255),
    monthly_income text,
    marital_status character varying(50),
    number_of_dependants smallint DEFAULT 0,
    emergency_contact_name character varying(255),
    emergency_contact_phone character varying(50),
    emergency_contact_relationship character varying(100),
    preferred_move_in_date date,
    max_budget text,
    gender character varying(50),
    address text,
    location character varying(255),
    postal_code character varying(50),
    bio text
);


--
-- Name: units; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.units (
    id text NOT NULL,
    property_id text NOT NULL,
    name text NOT NULL,
    bedrooms integer NOT NULL,
    bathrooms integer NOT NULL,
    default_rent_kobo bigint NOT NULL,
    default_period public."RentPeriod" NOT NULL,
    archived_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL,
    default_caution_deposit_kobo bigint DEFAULT 0 NOT NULL,
    default_service_charge_kobo bigint DEFAULT 0 NOT NULL,
    unit_type public."UnitType"
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    email text NOT NULL,
    password_hash text,
    first_name text NOT NULL,
    last_name text NOT NULL,
    phone text,
    role public."Role" DEFAULT 'TENANT'::public."Role" NOT NULL,
    email_verified_at timestamp(3) with time zone,
    id_verification_status public."IdVerificationStatus" DEFAULT 'NONE'::public."IdVerificationStatus" NOT NULL,
    token_version integer DEFAULT 0 NOT NULL,
    status public."UserStatus" DEFAULT 'ACTIVE'::public."UserStatus" NOT NULL,
    deactivated_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    name_locked_at timestamp(3) with time zone,
    nin_ciphertext text,
    nin_hash text,
    nin_last4 text,
    portfolio_size_estimate public."PortfolioSizeEstimate",
    verification_method public."VerificationMethod",
    verified_at timestamp(3) with time zone,
    phone_number character varying(50),
    primary_role character varying(20) DEFAULT 'tenant'::character varying NOT NULL,
    avatar_url text,
    account_status character varying(50) DEFAULT 'active'::character varying,
    deleted_at timestamp with time zone,
    deletion_reason text,
    restoration_fee_amount numeric(15,2),
    restoration_fee_status character varying(50) DEFAULT 'none'::character varying,
    restoration_fee_paid_at timestamp with time zone,
    restoration_payment_reference text
);


--
-- Name: verification_case_documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.verification_case_documents (
    id text NOT NULL,
    case_id text NOT NULL,
    file_id text NOT NULL,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: verification_case_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.verification_case_events (
    id text NOT NULL,
    case_id text NOT NULL,
    actor_id text,
    kind text NOT NULL,
    note text,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: verification_cases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.verification_cases (
    id text NOT NULL,
    type public."VerificationCaseType" NOT NULL,
    status public."VerificationCaseStatus" DEFAULT 'OPEN'::public."VerificationCaseStatus" NOT NULL,
    user_id text,
    attempt_id text,
    contact_email text,
    reason text,
    requested_first_name text,
    requested_last_name text,
    decision_note text,
    decided_by_id text,
    decided_at timestamp(3) with time zone,
    opened_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL
);


--
-- Name: viewings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.viewings (
    id text NOT NULL,
    listing_id text NOT NULL,
    tenant_id text NOT NULL,
    landlord_id text NOT NULL,
    status public."ViewingStatus" DEFAULT 'REQUESTED'::public."ViewingStatus" NOT NULL,
    proposed_at timestamp(3) with time zone NOT NULL,
    proposed_by public."ViewingParty" NOT NULL,
    note text,
    decided_at timestamp(3) with time zone,
    cancelled_by_id text,
    created_at timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) with time zone NOT NULL,
    CONSTRAINT viewings_note_length CHECK (((note IS NULL) OR (char_length(note) <= 500)))
);


--
-- Name: appointment_proposals; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.appointment_proposals (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "branchId" text NOT NULL,
    "jobId" text NOT NULL,
    source spanr."AppointmentProposalSource" DEFAULT 'STAFF'::spanr."AppointmentProposalSource" NOT NULL,
    status spanr."AppointmentProposalStatus" DEFAULT 'PENDING'::spanr."AppointmentProposalStatus" NOT NULL,
    "previousAt" timestamp(3) without time zone,
    "proposedAt" timestamp(3) without time zone NOT NULL,
    "holdsPrevious" boolean NOT NULL,
    message text,
    "createdByUserId" text NOT NULL,
    "respondedAt" timestamp(3) without time zone,
    "respondedByUserId" text,
    "declineReason" text,
    "attentionRaisedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: audit_logs; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.audit_logs (
    id text NOT NULL,
    "actorId" text NOT NULL,
    action text NOT NULL,
    "entityType" text NOT NULL,
    "entityId" text NOT NULL,
    before jsonb,
    after jsonb,
    reason text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: branch_closures; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.branch_closures (
    id text NOT NULL,
    "branchId" text NOT NULL,
    "workshopId" text NOT NULL,
    date date NOT NULL,
    reason text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: branches; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.branches (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    name text NOT NULL,
    address text NOT NULL,
    latitude numeric(9,6),
    longitude numeric(9,6),
    "isActive" boolean DEFAULT true NOT NULL,
    landmark text,
    area text,
    city text,
    state text,
    phone text,
    "whatsappNumber" text,
    "openingHours" jsonb,
    bays integer,
    "isPrimary" boolean DEFAULT false NOT NULL,
    "autoAcceptCustomers" boolean DEFAULT true NOT NULL,
    "onlineBookingEnabled" boolean DEFAULT true NOT NULL,
    "slotMinutes" integer DEFAULT 60 NOT NULL,
    "maxPerSlot" integer,
    "maxPerDay" integer,
    "minNoticeHours" integer DEFAULT 2 NOT NULL,
    "maxDaysAhead" integer DEFAULT 30 NOT NULL,
    "noShowGraceMinutes" integer DEFAULT 60 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: customer_credits; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.customer_credits (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "customerId" text NOT NULL,
    amount integer NOT NULL,
    "paymentId" text NOT NULL,
    "jobId" text NOT NULL,
    reason text,
    "createdById" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: customer_notes; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.customer_notes (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "customerId" text NOT NULL,
    kind spanr."CustomerNoteKind" DEFAULT 'NOTE'::spanr."CustomerNoteKind" NOT NULL,
    reason text,
    body text NOT NULL,
    "authorId" text,
    "authorName" text NOT NULL,
    "authorRole" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: customer_workshop_relationships; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.customer_workshop_relationships (
    id text NOT NULL,
    "customerId" text NOT NULL,
    "workshopId" text NOT NULL,
    "loyaltyPointsBalance" integer DEFAULT 0 NOT NULL,
    "lifetimePoints" integer DEFAULT 0 NOT NULL,
    "firstVisitAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "isFavorite" boolean DEFAULT false NOT NULL,
    status spanr."RelationshipStatus" DEFAULT 'ACTIVE'::spanr."RelationshipStatus" NOT NULL,
    source spanr."RelationshipSource" DEFAULT 'MIGRATED'::spanr."RelationshipSource" NOT NULL,
    "requestedAt" timestamp(3) without time zone,
    "decidedAt" timestamp(3) without time zone,
    "decidedByStaffId" text,
    "addedByStaffId" text,
    "declineReason" text,
    "leftAt" timestamp(3) without time zone,
    "blockedReason" text,
    "firstBranchId" text,
    "referredByCustomerId" text,
    "displayName" text,
    notes text,
    "flagReason" text,
    "flagNote" text,
    "flaggedAt" timestamp(3) without time zone,
    "flaggedByName" text,
    "preferredChannel" spanr."ContactChannel",
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: customers; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.customers (
    id text NOT NULL,
    "userId" text NOT NULL,
    "fullName" text NOT NULL,
    "referralCode" text NOT NULL,
    "referredById" text,
    "whatsappOptIn" boolean DEFAULT true NOT NULL,
    "smsOptIn" boolean DEFAULT true NOT NULL,
    "offersOptIn" boolean DEFAULT true NOT NULL,
    "dateOfBirth" date,
    "isClaimed" boolean DEFAULT true NOT NULL,
    "claimedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "deletedAt" timestamp(3) without time zone
);


--
-- Name: delivery_trips; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.delivery_trips (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "branchId" text,
    "jobId" text NOT NULL,
    leg spanr."TripLeg" NOT NULL,
    status spanr."TripStatus" DEFAULT 'UNASSIGNED'::spanr."TripStatus" NOT NULL,
    "driverId" text,
    "windowStart" timestamp(3) without time zone,
    "windowEnd" timestamp(3) without time zone,
    address text,
    landmark text,
    "accessNotes" text,
    "assignedAt" timestamp(3) without time zone,
    "enRouteAt" timestamp(3) without time zone,
    "arrivedAt" timestamp(3) without time zone,
    "endedAt" timestamp(3) without time zone,
    "collectedAt" timestamp(3) without time zone,
    "deliveredAt" timestamp(3) without time zone,
    "mileageKm" integer,
    checklist jsonb,
    problem spanr."TripProblem",
    "problemNote" text,
    "problemAt" timestamp(3) without time zone,
    "pinSkipRequestedAt" timestamp(3) without time zone,
    "pinSkipRequestNote" text,
    "pinSkipApprovedAt" timestamp(3) without time zone,
    "pinSkipApprovedById" text,
    "pinSkipReason" text,
    "collectionCode" text,
    "collectionCodeConfirmedAt" timestamp(3) without time zone,
    "cancelledAt" timestamp(3) without time zone,
    "cancelReason" text,
    "lateAlertedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: fleet_accounts; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.fleet_accounts (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "companyName" text NOT NULL,
    "billingEmail" text NOT NULL,
    "netTermsDays" integer DEFAULT 30 NOT NULL,
    "creditLimit" integer,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: invite_tokens; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.invite_tokens (
    id text NOT NULL,
    "userId" text NOT NULL,
    purpose spanr."InviteTokenPurpose" NOT NULL,
    "tokenHash" text NOT NULL,
    "expiresAt" timestamp(3) without time zone NOT NULL,
    "usedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: invoices; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.invoices (
    id text NOT NULL,
    "jobId" text NOT NULL,
    "workshopId" text NOT NULL,
    "invoiceNumber" text NOT NULL,
    subtotal integer NOT NULL,
    "discountTotal" integer DEFAULT 0 NOT NULL,
    "diagnosticCreditKobo" integer DEFAULT 0 NOT NULL,
    "taxableAmount" integer NOT NULL,
    "taxTotal" integer NOT NULL,
    total integer NOT NULL,
    "amountPaid" integer DEFAULT 0 NOT NULL,
    "amountDue" integer NOT NULL,
    "overpaidKobo" integer DEFAULT 0 NOT NULL,
    status spanr."InvoiceStatus" DEFAULT 'DRAFT'::spanr."InvoiceStatus" NOT NULL,
    "dueAt" timestamp(3) without time zone,
    "pdfUrl" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: job_items; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.job_items (
    id text NOT NULL,
    "jobId" text NOT NULL,
    "workshopId" text NOT NULL,
    "serviceId" text,
    "quoteId" text,
    name text NOT NULL,
    price integer NOT NULL,
    "minPrice" integer,
    "maxPrice" integer,
    "isRequired" boolean DEFAULT false NOT NULL,
    status spanr."JobItemStatus" DEFAULT 'PENDING_DIAGNOSIS'::spanr."JobItemStatus" NOT NULL,
    findings text,
    "technicianId" text,
    "isPart" boolean DEFAULT false NOT NULL,
    "partSource" spanr."PartSource",
    "partQty" integer DEFAULT 1 NOT NULL,
    "addedByStaff" boolean DEFAULT false NOT NULL,
    "pointsAwarded" integer DEFAULT 0 NOT NULL,
    "startedAt" timestamp(3) without time zone,
    "completedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: job_notes; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.job_notes (
    id text NOT NULL,
    "jobId" text NOT NULL,
    "workshopId" text NOT NULL,
    "authorId" text NOT NULL,
    body text NOT NULL,
    visibility spanr."JobNoteVisibility" DEFAULT 'TEAM'::spanr."JobNoteVisibility" NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: job_photos; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.job_photos (
    id text NOT NULL,
    "jobId" text NOT NULL,
    "workshopId" text NOT NULL,
    "jobItemId" text,
    "tripId" text,
    context spanr."PhotoContext" NOT NULL,
    "s3Key" text NOT NULL,
    "cdnUrl" text NOT NULL,
    "thumbCdnUrl" text,
    "uploadedById" text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: job_timeline; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.job_timeline (
    id text NOT NULL,
    "jobId" text NOT NULL,
    "workshopId" text NOT NULL,
    "eventType" text NOT NULL,
    "fromStatus" spanr."JobStatus",
    "toStatus" spanr."JobStatus",
    "actorId" text,
    metadata jsonb,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: jobs; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.jobs (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "branchId" text,
    "customerId" text NOT NULL,
    "vehicleId" text NOT NULL,
    "assignedTechnicianId" text,
    "plannedTechnicianId" text,
    "jobNumber" text,
    "nextQuoteSeq" integer DEFAULT 1 NOT NULL,
    "nextInvoiceSeq" integer DEFAULT 1 NOT NULL,
    status spanr."JobStatus" DEFAULT 'INTAKE_PENDING'::spanr."JobStatus" NOT NULL,
    "intakeChannel" spanr."IntakeChannel" NOT NULL,
    "handoverMethod" spanr."HandoverMethod" NOT NULL,
    "paymentPolicySnapshot" spanr."PaymentPolicy" NOT NULL,
    "diagnosticFee" integer DEFAULT 0 NOT NULL,
    "diagnosticFeePaid" boolean DEFAULT false NOT NULL,
    "pickupFee" integer DEFAULT 0 NOT NULL,
    "returnMethod" spanr."ReturnMethod" DEFAULT 'WORKSHOP_PICKUP'::spanr."ReturnMethod" NOT NULL,
    "returnFee" integer DEFAULT 0 NOT NULL,
    "returnAddress" text,
    "customerNotes" text,
    "complaintReply" text,
    "complaintRepliedAt" timestamp(3) without time zone,
    "pickupAddress" text,
    "pickupWindowStart" timestamp(3) without time zone,
    "pickupWindowEnd" timestamp(3) without time zone,
    "returnWindowStart" timestamp(3) without time zone,
    "returnWindowEnd" timestamp(3) without time zone,
    "pickupDriverId" text,
    "pickupAccessNotes" text,
    "pickupEnRouteAt" timestamp(3) without time zone,
    "pickupCollectedAt" timestamp(3) without time zone,
    "appointmentAt" timestamp(3) without time zone,
    "diagnosisSubmittedAt" timestamp(3) without time zone,
    "quoteExpiresAt" timestamp(3) without time zone,
    "paymentDueAt" timestamp(3) without time zone,
    "awaitingPickupSince" timestamp(3) without time zone,
    "completedAt" timestamp(3) without time zone,
    "cancelledAt" timestamp(3) without time zone,
    "arrivedAt" timestamp(3) without time zone,
    "departedAt" timestamp(3) without time zone,
    "cancellationReason" text,
    "cancelReasonCode" text,
    "parallelAllowed" boolean DEFAULT false NOT NULL,
    "parallelReason" text,
    "idempotencyKey" text,
    "comebackOfId" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "deletedAt" timestamp(3) without time zone
);


--
-- Name: leave_requests; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.leave_requests (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "branchId" text,
    "staffId" text NOT NULL,
    "fromDate" date NOT NULL,
    "toDate" date NOT NULL,
    reason text NOT NULL,
    status spanr."LeaveStatus" DEFAULT 'PENDING'::spanr."LeaveStatus" NOT NULL,
    "leaveType" spanr."LeaveType" DEFAULT 'OTHER'::spanr."LeaveType" NOT NULL,
    "decidedById" text,
    "decidedByName" text,
    "decidedAt" timestamp(3) without time zone,
    "declineReason" text,
    "decisionNote" text,
    "cancelledById" text,
    "cancelledByName" text,
    "cancelledAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: listing_reservations; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.listing_reservations (
    id text NOT NULL,
    "listingId" text NOT NULL,
    "workshopId" text NOT NULL,
    "customerId" text,
    "buyerName" text,
    "buyerPhone" text,
    "leadId" text,
    "depositPaid" integer DEFAULT 0 NOT NULL,
    status spanr."ReservationStatus" DEFAULT 'PENDING'::spanr."ReservationStatus" NOT NULL,
    "expiresAt" timestamp(3) without time zone,
    notes text,
    "createdById" text,
    "cancelledAt" timestamp(3) without time zone,
    "cancelReason" text,
    "convertedAt" timestamp(3) without time zone,
    "expiredAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: loyalty_redemptions; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.loyalty_redemptions (
    id text NOT NULL,
    "customerId" text NOT NULL,
    "workshopId" text NOT NULL,
    "rewardId" text NOT NULL,
    "appliedToJobId" text,
    status text DEFAULT 'APPLIED'::text NOT NULL,
    "redeemedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: loyalty_rewards; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.loyalty_rewards (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    name text NOT NULL,
    "pointCost" integer NOT NULL,
    "rewardType" spanr."LoyaltyRewardType" NOT NULL,
    "rewardValue" integer NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: loyalty_transactions; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.loyalty_transactions (
    id text NOT NULL,
    "customerId" text NOT NULL,
    "workshopId" text NOT NULL,
    "jobId" text,
    type spanr."LoyaltyTransactionType" NOT NULL,
    points integer NOT NULL,
    reason text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: notification_preferences; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.notification_preferences (
    id text NOT NULL,
    "customerId" text NOT NULL,
    "whatsappOptIn" boolean DEFAULT true NOT NULL,
    "smsOptIn" boolean DEFAULT true NOT NULL,
    "emailOptIn" boolean DEFAULT true NOT NULL,
    "offersOptIn" boolean DEFAULT true NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: notifications; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.notifications (
    id text NOT NULL,
    "userId" text NOT NULL,
    type text NOT NULL,
    channel spanr."NotificationChannel" NOT NULL,
    status spanr."NotificationStatus" DEFAULT 'QUEUED'::spanr."NotificationStatus" NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    metadata jsonb,
    "readAt" timestamp(3) without time zone,
    "sentAt" timestamp(3) without time zone,
    "failReason" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: otp_logs; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.otp_logs (
    id text NOT NULL,
    "userId" text,
    phone text NOT NULL,
    "codeHash" text NOT NULL,
    purpose text NOT NULL,
    "expiresAt" timestamp(3) without time zone NOT NULL,
    "usedAt" timestamp(3) without time zone,
    attempts integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: part_requests; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.part_requests (
    id text NOT NULL,
    "jobId" text NOT NULL,
    "workshopId" text NOT NULL,
    "jobItemId" text,
    name text NOT NULL,
    quantity integer DEFAULT 1 NOT NULL,
    "neededBy" timestamp(3) without time zone,
    note text,
    status spanr."PartRequestStatus" DEFAULT 'REQUESTED'::spanr."PartRequestStatus" NOT NULL,
    "requestedById" text,
    "requestedByName" text,
    supplier text,
    "orderedAt" timestamp(3) without time zone,
    "expectedAt" timestamp(3) without time zone,
    "receivedAt" timestamp(3) without time zone,
    "receivedById" text,
    cost integer,
    "quotedPrice" integer,
    "costVariance" integer,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: payments; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.payments (
    id text NOT NULL,
    "jobId" text NOT NULL,
    "workshopId" text NOT NULL,
    amount integer NOT NULL,
    currency text DEFAULT 'NGN'::text NOT NULL,
    method spanr."PaymentMethod" NOT NULL,
    type spanr."PaymentType" NOT NULL,
    status spanr."PaymentStatus" DEFAULT 'PENDING'::spanr."PaymentStatus" NOT NULL,
    "providerRef" text,
    "refundOfId" text,
    "authorizedById" text,
    "rawGatewayPayload" jsonb,
    "idempotencyKey" text,
    "forDiagnosticFee" boolean DEFAULT false NOT NULL,
    "paidAt" timestamp(3) without time zone,
    "voidedAt" timestamp(3) without time zone,
    "voidedById" text,
    "voidReason" text,
    "refundReason" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: platform_admin_profiles; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.platform_admin_profiles (
    id text NOT NULL,
    "userId" text NOT NULL,
    "fullName" text NOT NULL,
    role spanr."PlatformAdminRole" DEFAULT 'ADMIN'::spanr."PlatformAdminRole" NOT NULL,
    "lastLoginAt" timestamp(3) without time zone,
    "createdById" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: platform_audit_logs; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.platform_audit_logs (
    id text NOT NULL,
    action text NOT NULL,
    "targetType" text NOT NULL,
    "targetId" text NOT NULL,
    "actorLabel" text,
    "actorId" text,
    details jsonb,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: quotes; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.quotes (
    id text NOT NULL,
    "jobId" text NOT NULL,
    "workshopId" text NOT NULL,
    "quoteNumber" text,
    "quoteType" spanr."QuoteType" DEFAULT 'ORIGINAL'::spanr."QuoteType" NOT NULL,
    status spanr."QuoteStatus" DEFAULT 'PENDING'::spanr."QuoteStatus" NOT NULL,
    subtotal integer NOT NULL,
    "discountTotal" integer DEFAULT 0 NOT NULL,
    "taxTotal" integer DEFAULT 0 NOT NULL,
    total integer NOT NULL,
    "expiresAt" timestamp(3) without time zone,
    "respondedAt" timestamp(3) without time zone,
    "customerMessage" text,
    "declineReasonCode" text,
    "lineSnapshot" jsonb,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: ratings; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.ratings (
    id text NOT NULL,
    "jobId" text NOT NULL,
    "workshopId" text NOT NULL,
    "customerId" text NOT NULL,
    "technicianId" text,
    stars integer NOT NULL,
    comment text,
    "staffReply" text,
    "staffRepliedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: referrals; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.referrals (
    id text NOT NULL,
    "referrerId" text NOT NULL,
    "referredId" text NOT NULL,
    "codeUsed" text NOT NULL,
    status spanr."ReferralStatus" DEFAULT 'PENDING'::spanr."ReferralStatus" NOT NULL,
    "bonusAwardedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: refresh_tokens; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.refresh_tokens (
    id text NOT NULL,
    "userId" text NOT NULL,
    "tokenHash" text NOT NULL,
    "deviceInfo" text,
    "issuedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "expiresAt" timestamp(3) without time zone NOT NULL,
    "revokedAt" timestamp(3) without time zone,
    "replacedById" text
);


--
-- Name: sales_deposits; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.sales_deposits (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "reservationId" text NOT NULL,
    kind spanr."SalesDepositKind" DEFAULT 'DEPOSIT'::spanr."SalesDepositKind" NOT NULL,
    amount integer NOT NULL,
    method spanr."PaymentMethod" NOT NULL,
    reference text,
    "recordedById" text,
    "recordedByName" text,
    "idempotencyKey" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: sales_lead_activities; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.sales_lead_activities (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "leadId" text NOT NULL,
    "actorId" text,
    "actorName" text,
    kind spanr."SalesActivityKind" NOT NULL,
    body text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: sales_leads; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.sales_leads (
    id text NOT NULL,
    "listingId" text NOT NULL,
    "workshopId" text NOT NULL,
    "customerId" text,
    "buyerName" text,
    "buyerPhone" text,
    source text DEFAULT 'APP'::text NOT NULL,
    kind spanr."SalesLeadKind" NOT NULL,
    stage spanr."SalesLeadStage" DEFAULT 'NEW'::spanr."SalesLeadStage" NOT NULL,
    notes text,
    "assignedToId" text,
    "nextFollowUpAt" timestamp(3) without time zone,
    "lostReason" text,
    "closedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: scheduler_runs; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.scheduler_runs (
    id text NOT NULL,
    "ranAt" timestamp(3) without time zone NOT NULL,
    trigger text NOT NULL,
    counts jsonb NOT NULL,
    errors jsonb,
    "durationMs" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: service_templates; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.service_templates (
    id text NOT NULL,
    key text,
    name text NOT NULL,
    category text NOT NULL,
    description text,
    "suggestedMinPrice" integer NOT NULL,
    "suggestedMaxPrice" integer NOT NULL,
    "durationMins" integer,
    "sortOrder" integer DEFAULT 0 NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: services; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.services (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    name text NOT NULL,
    description text,
    category text NOT NULL,
    "basePrice" integer NOT NULL,
    "maxPrice" integer,
    "durationMins" integer,
    "loyaltyPoints" integer DEFAULT 0 NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "deletedAt" timestamp(3) without time zone,
    "templateId" text
);


--
-- Name: shift_clocks; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.shift_clocks (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "branchId" text,
    "staffId" text NOT NULL,
    "startedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "endedAt" timestamp(3) without time zone,
    "startedBy" text DEFAULT 'SELF'::text NOT NULL,
    "endedBy" text,
    "startedById" text,
    "endedById" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: staff_profiles; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.staff_profiles (
    id text NOT NULL,
    "userId" text NOT NULL,
    "workshopId" text,
    "branchId" text,
    role spanr."StaffRole" NOT NULL,
    "fullName" text NOT NULL,
    "avatarUrl" text,
    "isOnShift" boolean DEFAULT false NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: staff_shifts; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.staff_shifts (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "branchId" text,
    "staffId" text NOT NULL,
    date date NOT NULL,
    kind spanr."ShiftKind" DEFAULT 'WORK'::spanr."ShiftKind" NOT NULL,
    "startMin" integer,
    "endMin" integer,
    note text,
    "leaveId" text,
    "updatedById" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: technician_stats; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.technician_stats (
    id text NOT NULL,
    "staffProfileId" text NOT NULL,
    "workshopId" text NOT NULL,
    "jobsCompleted" integer DEFAULT 0 NOT NULL,
    "totalPoints" integer DEFAULT 0 NOT NULL,
    "averageRating" numeric(3,2),
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: trip_events; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.trip_events (
    id text NOT NULL,
    "tripId" text NOT NULL,
    "workshopId" text NOT NULL,
    type text NOT NULL,
    "actorId" text,
    metadata jsonb,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.users (
    id text NOT NULL,
    "userType" spanr."UserType" NOT NULL,
    email text,
    phone text,
    "passwordHash" text,
    "authMethod" spanr."AuthMethod" NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "walkthroughCompletedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "deletedAt" timestamp(3) without time zone
);


--
-- Name: vehicle_edit_logs; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.vehicle_edit_logs (
    id text NOT NULL,
    "vehicleId" text NOT NULL,
    "changedById" text NOT NULL,
    "fieldName" text NOT NULL,
    "oldValue" text,
    "newValue" text,
    "changedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: vehicle_handovers; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.vehicle_handovers (
    id text NOT NULL,
    "jobId" text NOT NULL,
    "workshopId" text NOT NULL,
    method spanr."HandoverMethod" NOT NULL,
    status spanr."HandoverStatus" DEFAULT 'SCHEDULED'::spanr."HandoverStatus" NOT NULL,
    address text,
    "scheduledWindowStart" timestamp(3) without time zone,
    "scheduledWindowEnd" timestamp(3) without time zone,
    "driverId" text,
    "handoverPin" text,
    "pinAttempts" integer DEFAULT 0 NOT NULL,
    "pinLockedUntil" timestamp(3) without time zone,
    "paymentCollected" boolean DEFAULT false NOT NULL,
    "paymentMethodUsed" spanr."PaymentMethod",
    "confirmedAt" timestamp(3) without time zone,
    "pinSkipped" boolean DEFAULT false NOT NULL,
    "pinSkipReason" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: vehicle_image_cache; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.vehicle_image_cache (
    id text NOT NULL,
    key text NOT NULL,
    url text,
    source text NOT NULL,
    attribution text,
    "fetchedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "lastError" text
);


--
-- Name: vehicle_listings; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.vehicle_listings (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "vehicleId" text,
    make text NOT NULL,
    model text NOT NULL,
    year integer NOT NULL,
    price bigint NOT NULL,
    mileage integer,
    description text,
    "inspectionChecklist" jsonb,
    images jsonb DEFAULT '[]'::jsonb NOT NULL,
    transmission text,
    "fuelType" text,
    "bodyType" text,
    color text,
    condition text,
    status spanr."ListingStatus" DEFAULT 'DRAFT'::spanr."ListingStatus" NOT NULL,
    "listedAt" timestamp(3) without time zone,
    "soldAt" timestamp(3) without time zone,
    "soldPrice" bigint,
    "soldById" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: vehicle_share_consents; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.vehicle_share_consents (
    id text NOT NULL,
    "vehicleId" text NOT NULL,
    "customerId" text NOT NULL,
    "workshopId" text NOT NULL,
    "grantedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "revokedAt" timestamp(3) without time zone
);


--
-- Name: vehicles; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.vehicles (
    id text NOT NULL,
    "customerId" text NOT NULL,
    make text NOT NULL,
    model text NOT NULL,
    year integer NOT NULL,
    "plateNumber" text NOT NULL,
    "plateKey" text DEFAULT ''::text NOT NULL,
    color text,
    vin text,
    mileage integer,
    "photoUrl" text,
    "lastEditedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "deletedAt" timestamp(3) without time zone
);


--
-- Name: workshop_cancellation_policies; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.workshop_cancellation_policies (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "atOrBeforeStatus" spanr."JobStatus" NOT NULL,
    "refundPercentage" integer NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: workshop_leads; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.workshop_leads (
    id text NOT NULL,
    "workshopName" text NOT NULL,
    "contactName" text NOT NULL,
    phone text NOT NULL,
    email text,
    city text,
    state text,
    address text,
    "branchCount" integer,
    "heardFrom" text,
    message text,
    status spanr."WorkshopLeadStatus" DEFAULT 'NEW'::spanr."WorkshopLeadStatus" NOT NULL,
    checklist jsonb,
    "cacNumber" text,
    notes text,
    "rejectedReason" text,
    "decidedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: workshop_photos; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.workshop_photos (
    id text NOT NULL,
    "workshopId" text NOT NULL,
    "branchId" text,
    url text NOT NULL,
    caption text,
    "sortOrder" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: workshops; Type: TABLE; Schema: spanr; Owner: -
--

CREATE TABLE spanr.workshops (
    id text NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    "logoUrl" text,
    "contactEmail" text,
    "contactPhone" text,
    "vatRate" numeric(5,2) DEFAULT 7.5 NOT NULL,
    "defaultPickupFee" integer DEFAULT 0 NOT NULL,
    "defaultReturnFee" integer DEFAULT 0 NOT NULL,
    "defaultDiagnosticFee" integer DEFAULT 0 NOT NULL,
    "partsHandlerId" text,
    "paymentPolicy" spanr."PaymentPolicy" DEFAULT 'PAY_BEFORE_WORK'::spanr."PaymentPolicy" NOT NULL,
    "quoteExpiryDays" integer DEFAULT 5 NOT NULL,
    "depositPercentage" integer DEFAULT 30 NOT NULL,
    "depositEnabled" boolean DEFAULT false NOT NULL,
    "nextJobSeq" integer DEFAULT 1 NOT NULL,
    "loyaltyEnabled" boolean DEFAULT true NOT NULL,
    "loyaltyEarnRatePoints" integer DEFAULT 1 NOT NULL,
    "loyaltyWelcomeBonusPoints" integer DEFAULT 0 NOT NULL,
    "loyaltyReferralBonusPoints" integer DEFAULT 100 NOT NULL,
    "enabledModules" spanr."WorkshopModule"[] DEFAULT ARRAY['DELIVERY'::spanr."WorkshopModule"],
    currency text DEFAULT 'NGN'::text NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "onboardingStatus" spanr."WorkshopOnboardingStatus" DEFAULT 'SETTING_UP'::spanr."WorkshopOnboardingStatus" NOT NULL,
    "setupStepsDone" text[] DEFAULT ARRAY[]::text[],
    "setupCompletedAt" timestamp(3) without time zone,
    "visibleOnSpanr" boolean DEFAULT false NOT NULL,
    "verifiedAt" timestamp(3) without time zone,
    "suspendedAt" timestamp(3) without time zone,
    "suspendedReason" text,
    "closedAt" timestamp(3) without time zone,
    "featuredUntil" timestamp(3) without time zone,
    "cacNumber" text,
    "leadId" text,
    tagline text,
    description text,
    "coverImageUrl" text,
    "whatsappNumber" text,
    features text[] DEFAULT ARRAY[]::text[],
    "priceBand" integer,
    "primaryCategory" text,
    "publicCode" text,
    "joinCode" text DEFAULT upper(substr(md5(((random())::text || (clock_timestamp())::text)), 1, 8)) NOT NULL,
    "joinLinkEnabled" boolean DEFAULT true NOT NULL,
    "rejoinCooldownDays" integer DEFAULT 30 NOT NULL,
    "joinLinkHourlyLimit" integer DEFAULT 30 NOT NULL,
    "dailyJoinRequestLimit" integer DEFAULT 50 NOT NULL,
    "paystackSubaccountCode" text,
    "payoutBankCode" text,
    "payoutBankName" text,
    "payoutAccountLast4" text,
    "payoutAccountName" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "deletedAt" timestamp(3) without time zone
);


--
-- Name: _prisma_migrations _prisma_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public._prisma_migrations
    ADD CONSTRAINT _prisma_migrations_pkey PRIMARY KEY (id);


--
-- Name: applications applications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_pkey PRIMARY KEY (id);


--
-- Name: approval_requests approval_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approval_requests
    ADD CONSTRAINT approval_requests_pkey PRIMARY KEY (id);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: chat_messages chat_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_pkey PRIMARY KEY (id);


--
-- Name: conversation_reads conversation_reads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversation_reads
    ADD CONSTRAINT conversation_reads_pkey PRIMARY KEY (conversation_id, user_id);


--
-- Name: conversations conversations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_pkey PRIMARY KEY (id);


--
-- Name: files files_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.files
    ADD CONSTRAINT files_pkey PRIMARY KEY (id);


--
-- Name: idempotency_keys idempotency_keys_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.idempotency_keys
    ADD CONSTRAINT idempotency_keys_pkey PRIMARY KEY (id);


--
-- Name: invoice_lines invoice_lines_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoice_lines
    ADD CONSTRAINT invoice_lines_pkey PRIMARY KEY (id);


--
-- Name: invoices invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_pkey PRIMARY KEY (id);


--
-- Name: landlord_profiles landlord_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landlord_profiles
    ADD CONSTRAINT landlord_profiles_pkey PRIMARY KEY (user_id);


--
-- Name: leases leases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leases
    ADD CONSTRAINT leases_pkey PRIMARY KEY (id);


--
-- Name: listing_approval_queue listing_approval_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_approval_queue
    ADD CONSTRAINT listing_approval_queue_pkey PRIMARY KEY (id);


--
-- Name: listing_false_alarms listing_false_alarms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_false_alarms
    ADD CONSTRAINT listing_false_alarms_pkey PRIMARY KEY (id);


--
-- Name: listing_views listing_views_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_views
    ADD CONSTRAINT listing_views_pkey PRIMARY KEY (listing_id, viewer_key, day);


--
-- Name: listings listings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listings
    ADD CONSTRAINT listings_pkey PRIMARY KEY (id);


--
-- Name: maintenance_requests maintenance_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance_requests
    ADD CONSTRAINT maintenance_requests_pkey PRIMARY KEY (id);


--
-- Name: manager_access manager_access_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manager_access
    ADD CONSTRAINT manager_access_pkey PRIMARY KEY (id);


--
-- Name: manager_property_scopes manager_property_scopes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manager_property_scopes
    ADD CONSTRAINT manager_property_scopes_pkey PRIMARY KEY (id);


--
-- Name: messages messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_pkey PRIMARY KEY (id);


--
-- Name: move_out_deductions move_out_deductions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.move_out_deductions
    ADD CONSTRAINT move_out_deductions_pkey PRIMARY KEY (id);


--
-- Name: move_out_photos move_out_photos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.move_out_photos
    ADD CONSTRAINT move_out_photos_pkey PRIMARY KEY (id);


--
-- Name: move_out_records move_out_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.move_out_records
    ADD CONSTRAINT move_out_records_pkey PRIMARY KEY (id);


--
-- Name: nin_lookup_logs nin_lookup_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nin_lookup_logs
    ADD CONSTRAINT nin_lookup_logs_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: payment_events payment_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_events
    ADD CONSTRAINT payment_events_pkey PRIMARY KEY (id);


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);


--
-- Name: payout_accounts payout_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_accounts
    ADD CONSTRAINT payout_accounts_pkey PRIMARY KEY (id);


--
-- Name: properties properties_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.properties
    ADD CONSTRAINT properties_pkey PRIMARY KEY (id);


--
-- Name: property_amenities property_amenities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_amenities
    ADD CONSTRAINT property_amenities_pkey PRIMARY KEY (property_id, amenity);


--
-- Name: property_applications property_applications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_applications
    ADD CONSTRAINT property_applications_pkey PRIMARY KEY (id);


--
-- Name: property_applications property_applications_property_id_tenant_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_applications
    ADD CONSTRAINT property_applications_property_id_tenant_id_key UNIQUE (property_id, tenant_id);


--
-- Name: property_blocks property_blocks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_blocks
    ADD CONSTRAINT property_blocks_pkey PRIMARY KEY (id);


--
-- Name: property_inspections property_inspections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_inspections
    ADD CONSTRAINT property_inspections_pkey PRIMARY KEY (id);


--
-- Name: property_photos property_photos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_photos
    ADD CONSTRAINT property_photos_pkey PRIMARY KEY (property_id, file_id);


--
-- Name: property_units property_units_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_units
    ADD CONSTRAINT property_units_pkey PRIMARY KEY (id);


--
-- Name: purpose_tokens purpose_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purpose_tokens
    ADD CONSTRAINT purpose_tokens_pkey PRIMARY KEY (jti);


--
-- Name: ratings ratings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ratings
    ADD CONSTRAINT ratings_pkey PRIMARY KEY (id);


--
-- Name: ratings ratings_rater_id_ratee_id_rating_type_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ratings
    ADD CONSTRAINT ratings_rater_id_ratee_id_rating_type_key UNIQUE (rater_id, ratee_id, rating_type);


--
-- Name: receipts receipts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.receipts
    ADD CONSTRAINT receipts_pkey PRIMARY KEY (id);


--
-- Name: refresh_tokens refresh_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_pkey PRIMARY KEY (id);


--
-- Name: reminder_logs reminder_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reminder_logs
    ADD CONSTRAINT reminder_logs_pkey PRIMARY KEY (id);


--
-- Name: renewal_offers renewal_offers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.renewal_offers
    ADD CONSTRAINT renewal_offers_pkey PRIMARY KEY (id);


--
-- Name: renewal_prompt_logs renewal_prompt_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.renewal_prompt_logs
    ADD CONSTRAINT renewal_prompt_logs_pkey PRIMARY KEY (id);


--
-- Name: rent_invoices rent_invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rent_invoices
    ADD CONSTRAINT rent_invoices_pkey PRIMARY KEY (id);


--
-- Name: rent_payments rent_payments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rent_payments
    ADD CONSTRAINT rent_payments_pkey PRIMARY KEY (id);


--
-- Name: repair_events repair_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repair_events
    ADD CONSTRAINT repair_events_pkey PRIMARY KEY (id);


--
-- Name: repair_photos repair_photos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repair_photos
    ADD CONSTRAINT repair_photos_pkey PRIMARY KEY (id);


--
-- Name: repair_requests repair_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repair_requests
    ADD CONSTRAINT repair_requests_pkey PRIMARY KEY (id);


--
-- Name: reports reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_pkey PRIMARY KEY (id);


--
-- Name: review_flags review_flags_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_flags
    ADD CONSTRAINT review_flags_pkey PRIMARY KEY (id);


--
-- Name: reviews reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_pkey PRIMARY KEY (id);


--
-- Name: saved_listings saved_listings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_listings
    ADD CONSTRAINT saved_listings_pkey PRIMARY KEY (user_id, listing_id);


--
-- Name: saved_properties saved_properties_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_properties
    ADD CONSTRAINT saved_properties_pkey PRIMARY KEY (user_id, property_id);


--
-- Name: saved_search_matches saved_search_matches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_search_matches
    ADD CONSTRAINT saved_search_matches_pkey PRIMARY KEY (saved_search_id, listing_id);


--
-- Name: saved_searches saved_searches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_searches
    ADD CONSTRAINT saved_searches_pkey PRIMARY KEY (id);


--
-- Name: settings settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (key);


--
-- Name: signup_attempts signup_attempts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.signup_attempts
    ADD CONSTRAINT signup_attempts_pkey PRIMARY KEY (id);


--
-- Name: support_messages support_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_messages
    ADD CONSTRAINT support_messages_pkey PRIMARY KEY (id);


--
-- Name: support_threads support_threads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_threads
    ADD CONSTRAINT support_threads_pkey PRIMARY KEY (id);


--
-- Name: tenancies tenancies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenancies
    ADD CONSTRAINT tenancies_pkey PRIMARY KEY (id);


--
-- Name: tenant_profiles tenant_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant_profiles
    ADD CONSTRAINT tenant_profiles_pkey PRIMARY KEY (user_id);


--
-- Name: units units_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.units
    ADD CONSTRAINT units_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: verification_case_documents verification_case_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_case_documents
    ADD CONSTRAINT verification_case_documents_pkey PRIMARY KEY (id);


--
-- Name: verification_case_events verification_case_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_case_events
    ADD CONSTRAINT verification_case_events_pkey PRIMARY KEY (id);


--
-- Name: verification_cases verification_cases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_cases
    ADD CONSTRAINT verification_cases_pkey PRIMARY KEY (id);


--
-- Name: viewings viewings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.viewings
    ADD CONSTRAINT viewings_pkey PRIMARY KEY (id);


--
-- Name: appointment_proposals appointment_proposals_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.appointment_proposals
    ADD CONSTRAINT appointment_proposals_pkey PRIMARY KEY (id);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: branch_closures branch_closures_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.branch_closures
    ADD CONSTRAINT branch_closures_pkey PRIMARY KEY (id);


--
-- Name: branches branches_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.branches
    ADD CONSTRAINT branches_pkey PRIMARY KEY (id);


--
-- Name: customer_credits customer_credits_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.customer_credits
    ADD CONSTRAINT customer_credits_pkey PRIMARY KEY (id);


--
-- Name: customer_notes customer_notes_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.customer_notes
    ADD CONSTRAINT customer_notes_pkey PRIMARY KEY (id);


--
-- Name: customer_workshop_relationships customer_workshop_relationships_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.customer_workshop_relationships
    ADD CONSTRAINT customer_workshop_relationships_pkey PRIMARY KEY (id);


--
-- Name: customers customers_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);


--
-- Name: delivery_trips delivery_trips_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.delivery_trips
    ADD CONSTRAINT delivery_trips_pkey PRIMARY KEY (id);


--
-- Name: fleet_accounts fleet_accounts_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.fleet_accounts
    ADD CONSTRAINT fleet_accounts_pkey PRIMARY KEY (id);


--
-- Name: invite_tokens invite_tokens_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.invite_tokens
    ADD CONSTRAINT invite_tokens_pkey PRIMARY KEY (id);


--
-- Name: invoices invoices_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.invoices
    ADD CONSTRAINT invoices_pkey PRIMARY KEY (id);


--
-- Name: job_items job_items_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_items
    ADD CONSTRAINT job_items_pkey PRIMARY KEY (id);


--
-- Name: job_notes job_notes_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_notes
    ADD CONSTRAINT job_notes_pkey PRIMARY KEY (id);


--
-- Name: job_photos job_photos_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_photos
    ADD CONSTRAINT job_photos_pkey PRIMARY KEY (id);


--
-- Name: job_timeline job_timeline_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_timeline
    ADD CONSTRAINT job_timeline_pkey PRIMARY KEY (id);


--
-- Name: jobs jobs_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.jobs
    ADD CONSTRAINT jobs_pkey PRIMARY KEY (id);


--
-- Name: leave_requests leave_requests_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.leave_requests
    ADD CONSTRAINT leave_requests_pkey PRIMARY KEY (id);


--
-- Name: listing_reservations listing_reservations_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.listing_reservations
    ADD CONSTRAINT listing_reservations_pkey PRIMARY KEY (id);


--
-- Name: loyalty_redemptions loyalty_redemptions_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.loyalty_redemptions
    ADD CONSTRAINT loyalty_redemptions_pkey PRIMARY KEY (id);


--
-- Name: loyalty_rewards loyalty_rewards_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.loyalty_rewards
    ADD CONSTRAINT loyalty_rewards_pkey PRIMARY KEY (id);


--
-- Name: loyalty_transactions loyalty_transactions_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.loyalty_transactions
    ADD CONSTRAINT loyalty_transactions_pkey PRIMARY KEY (id);


--
-- Name: notification_preferences notification_preferences_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.notification_preferences
    ADD CONSTRAINT notification_preferences_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: otp_logs otp_logs_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.otp_logs
    ADD CONSTRAINT otp_logs_pkey PRIMARY KEY (id);


--
-- Name: part_requests part_requests_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.part_requests
    ADD CONSTRAINT part_requests_pkey PRIMARY KEY (id);


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);


--
-- Name: platform_admin_profiles platform_admin_profiles_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.platform_admin_profiles
    ADD CONSTRAINT platform_admin_profiles_pkey PRIMARY KEY (id);


--
-- Name: platform_audit_logs platform_audit_logs_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.platform_audit_logs
    ADD CONSTRAINT platform_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: quotes quotes_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.quotes
    ADD CONSTRAINT quotes_pkey PRIMARY KEY (id);


--
-- Name: ratings ratings_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.ratings
    ADD CONSTRAINT ratings_pkey PRIMARY KEY (id);


--
-- Name: referrals referrals_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.referrals
    ADD CONSTRAINT referrals_pkey PRIMARY KEY (id);


--
-- Name: refresh_tokens refresh_tokens_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.refresh_tokens
    ADD CONSTRAINT refresh_tokens_pkey PRIMARY KEY (id);


--
-- Name: sales_deposits sales_deposits_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.sales_deposits
    ADD CONSTRAINT sales_deposits_pkey PRIMARY KEY (id);


--
-- Name: sales_lead_activities sales_lead_activities_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.sales_lead_activities
    ADD CONSTRAINT sales_lead_activities_pkey PRIMARY KEY (id);


--
-- Name: sales_leads sales_leads_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.sales_leads
    ADD CONSTRAINT sales_leads_pkey PRIMARY KEY (id);


--
-- Name: scheduler_runs scheduler_runs_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.scheduler_runs
    ADD CONSTRAINT scheduler_runs_pkey PRIMARY KEY (id);


--
-- Name: service_templates service_templates_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.service_templates
    ADD CONSTRAINT service_templates_pkey PRIMARY KEY (id);


--
-- Name: services services_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.services
    ADD CONSTRAINT services_pkey PRIMARY KEY (id);


--
-- Name: shift_clocks shift_clocks_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.shift_clocks
    ADD CONSTRAINT shift_clocks_pkey PRIMARY KEY (id);


--
-- Name: staff_profiles staff_profiles_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.staff_profiles
    ADD CONSTRAINT staff_profiles_pkey PRIMARY KEY (id);


--
-- Name: staff_shifts staff_shifts_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.staff_shifts
    ADD CONSTRAINT staff_shifts_pkey PRIMARY KEY (id);


--
-- Name: technician_stats technician_stats_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.technician_stats
    ADD CONSTRAINT technician_stats_pkey PRIMARY KEY (id);


--
-- Name: trip_events trip_events_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.trip_events
    ADD CONSTRAINT trip_events_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: vehicle_edit_logs vehicle_edit_logs_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_edit_logs
    ADD CONSTRAINT vehicle_edit_logs_pkey PRIMARY KEY (id);


--
-- Name: vehicle_handovers vehicle_handovers_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_handovers
    ADD CONSTRAINT vehicle_handovers_pkey PRIMARY KEY (id);


--
-- Name: vehicle_image_cache vehicle_image_cache_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_image_cache
    ADD CONSTRAINT vehicle_image_cache_pkey PRIMARY KEY (id);


--
-- Name: vehicle_listings vehicle_listings_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_listings
    ADD CONSTRAINT vehicle_listings_pkey PRIMARY KEY (id);


--
-- Name: vehicle_share_consents vehicle_share_consents_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_share_consents
    ADD CONSTRAINT vehicle_share_consents_pkey PRIMARY KEY (id);


--
-- Name: vehicles vehicles_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicles
    ADD CONSTRAINT vehicles_pkey PRIMARY KEY (id);


--
-- Name: workshop_cancellation_policies workshop_cancellation_policies_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.workshop_cancellation_policies
    ADD CONSTRAINT workshop_cancellation_policies_pkey PRIMARY KEY (id);


--
-- Name: workshop_leads workshop_leads_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.workshop_leads
    ADD CONSTRAINT workshop_leads_pkey PRIMARY KEY (id);


--
-- Name: workshop_photos workshop_photos_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.workshop_photos
    ADD CONSTRAINT workshop_photos_pkey PRIMARY KEY (id);


--
-- Name: workshops workshops_pkey; Type: CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.workshops
    ADD CONSTRAINT workshops_pkey PRIMARY KEY (id);


--
-- Name: applications_landlord_id_status_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX applications_landlord_id_status_created_at_idx ON public.applications USING btree (landlord_id, status, created_at);


--
-- Name: applications_listing_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX applications_listing_id_idx ON public.applications USING btree (listing_id);


--
-- Name: applications_one_open_per_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX applications_one_open_per_tenant ON public.applications USING btree (listing_id, tenant_id) WHERE (status = ANY (ARRAY['SUBMITTED'::public."ApplicationStatus", 'APPROVED'::public."ApplicationStatus"]));


--
-- Name: applications_tenant_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX applications_tenant_id_created_at_idx ON public.applications USING btree (tenant_id, created_at);


--
-- Name: approval_requests_landlord_id_status_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX approval_requests_landlord_id_status_created_at_idx ON public.approval_requests USING btree (landlord_id, status, created_at);


--
-- Name: approval_requests_manager_access_id_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX approval_requests_manager_access_id_status_idx ON public.approval_requests USING btree (manager_access_id, status);


--
-- Name: approval_requests_manager_user_id_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX approval_requests_manager_user_id_status_idx ON public.approval_requests USING btree (manager_user_id, status);


--
-- Name: approval_requests_status_expires_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX approval_requests_status_expires_at_idx ON public.approval_requests USING btree (status, expires_at);


--
-- Name: approval_requests_target_type_target_id_permission_key_stat_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX approval_requests_target_type_target_id_permission_key_stat_idx ON public.approval_requests USING btree (target_type, target_id, permission_key, status);


--
-- Name: audit_logs_action_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_logs_action_idx ON public.audit_logs USING btree (action);


--
-- Name: audit_logs_actor_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_logs_actor_id_idx ON public.audit_logs USING btree (actor_id);


--
-- Name: audit_logs_manager_access_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_logs_manager_access_id_created_at_idx ON public.audit_logs USING btree (manager_access_id, created_at);


--
-- Name: audit_logs_on_behalf_of_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_logs_on_behalf_of_id_idx ON public.audit_logs USING btree (on_behalf_of_id);


--
-- Name: conversation_reads_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX conversation_reads_user_id_idx ON public.conversation_reads USING btree (user_id);


--
-- Name: conversations_landlord_id_last_message_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX conversations_landlord_id_last_message_at_idx ON public.conversations USING btree (landlord_id, last_message_at);


--
-- Name: conversations_listing_id_tenant_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX conversations_listing_id_tenant_id_key ON public.conversations USING btree (listing_id, tenant_id);


--
-- Name: conversations_tenancy_id_tenant_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX conversations_tenancy_id_tenant_id_key ON public.conversations USING btree (tenancy_id, tenant_id);


--
-- Name: conversations_tenant_id_last_message_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX conversations_tenant_id_last_message_at_idx ON public.conversations USING btree (tenant_id, last_message_at);


--
-- Name: files_owner_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX files_owner_id_idx ON public.files USING btree (owner_id);


--
-- Name: idempotency_keys_user_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idempotency_keys_user_id_created_at_idx ON public.idempotency_keys USING btree (user_id, created_at);


--
-- Name: idempotency_keys_user_id_key_route_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idempotency_keys_user_id_key_route_key ON public.idempotency_keys USING btree (user_id, key, route);


--
-- Name: idx_leases_application_id_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_leases_application_id_unique ON public.leases USING btree (application_id) WHERE (application_id IS NOT NULL);


--
-- Name: idx_rent_invoices_application_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rent_invoices_application_id ON public.rent_invoices USING btree (application_id);


--
-- Name: idx_rent_invoices_landlord_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rent_invoices_landlord_id ON public.rent_invoices USING btree (landlord_id);


--
-- Name: idx_rent_invoices_tenant_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rent_invoices_tenant_id ON public.rent_invoices USING btree (tenant_id);


--
-- Name: invoice_lines_invoice_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX invoice_lines_invoice_id_idx ON public.invoice_lines USING btree (invoice_id);


--
-- Name: invoice_lines_late_fee_uidx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX invoice_lines_late_fee_uidx ON public.invoice_lines USING btree (invoice_id) WHERE (type = 'LATE_FEE'::public."InvoiceLineType");


--
-- Name: invoices_number_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX invoices_number_key ON public.invoices USING btree (number);


--
-- Name: invoices_tenancy_id_period_start_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX invoices_tenancy_id_period_start_key ON public.invoices USING btree (tenancy_id, period_start);


--
-- Name: invoices_tenancy_id_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX invoices_tenancy_id_status_idx ON public.invoices USING btree (tenancy_id, status);


--
-- Name: leases_tenancy_id_version_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX leases_tenancy_id_version_key ON public.leases USING btree (tenancy_id, version);


--
-- Name: listing_false_alarms_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listing_false_alarms_created_at_idx ON public.listing_false_alarms USING btree (created_at);


--
-- Name: listing_false_alarms_listing_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listing_false_alarms_listing_id_idx ON public.listing_false_alarms USING btree (listing_id);


--
-- Name: listings_landlord_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_landlord_id_idx ON public.listings USING btree (landlord_id);


--
-- Name: listings_one_open_per_unit; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX listings_one_open_per_unit ON public.listings USING btree (unit_id) WHERE (status = ANY (ARRAY['DRAFT'::public."ListingStatus", 'IN_REVIEW'::public."ListingStatus", 'LIVE'::public."ListingStatus", 'PAUSED'::public."ListingStatus", 'TAKEN_DOWN'::public."ListingStatus", 'CHANGES_REQUESTED'::public."ListingStatus"]));


--
-- Name: listings_status_annual_rent_kobo_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_status_annual_rent_kobo_idx ON public.listings USING btree (status, annual_rent_kobo);


--
-- Name: listings_status_annual_rent_kobo_published_at_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_status_annual_rent_kobo_published_at_id_idx ON public.listings USING btree (status, annual_rent_kobo, published_at, id);


--
-- Name: listings_status_available_from_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_status_available_from_idx ON public.listings USING btree (status, available_from);


--
-- Name: listings_status_featured_published_at_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_status_featured_published_at_id_idx ON public.listings USING btree (status, featured, published_at, id);


--
-- Name: listings_status_period_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_status_period_idx ON public.listings USING btree (status, period);


--
-- Name: listings_unit_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX listings_unit_id_idx ON public.listings USING btree (unit_id);


--
-- Name: manager_access_landlord_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX manager_access_landlord_id_idx ON public.manager_access USING btree (landlord_id);


--
-- Name: manager_access_manager_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX manager_access_manager_user_id_idx ON public.manager_access USING btree (manager_user_id);


--
-- Name: manager_property_scopes_manager_access_id_property_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX manager_property_scopes_manager_access_id_property_id_key ON public.manager_property_scopes USING btree (manager_access_id, property_id);


--
-- Name: messages_conversation_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX messages_conversation_id_created_at_idx ON public.messages USING btree (conversation_id, created_at);


--
-- Name: messages_sender_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX messages_sender_id_created_at_idx ON public.messages USING btree (sender_id, created_at);


--
-- Name: move_out_deductions_record_id_position_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX move_out_deductions_record_id_position_idx ON public.move_out_deductions USING btree (record_id, "position");


--
-- Name: move_out_photos_file_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX move_out_photos_file_id_key ON public.move_out_photos USING btree (file_id);


--
-- Name: move_out_photos_record_id_position_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX move_out_photos_record_id_position_idx ON public.move_out_photos USING btree (record_id, "position");


--
-- Name: move_out_records_status_disputed_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX move_out_records_status_disputed_at_idx ON public.move_out_records USING btree (status, disputed_at);


--
-- Name: move_out_records_tenancy_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX move_out_records_tenancy_id_key ON public.move_out_records USING btree (tenancy_id);


--
-- Name: nin_lookup_logs_attempt_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX nin_lookup_logs_attempt_id_created_at_idx ON public.nin_lookup_logs USING btree (attempt_id, created_at);


--
-- Name: nin_lookup_logs_ip_hash_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX nin_lookup_logs_ip_hash_created_at_idx ON public.nin_lookup_logs USING btree (ip_hash, created_at);


--
-- Name: notifications_one_unread_per_group; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX notifications_one_unread_per_group ON public.notifications USING btree (user_id, group_key) WHERE ((read_at IS NULL) AND (group_key IS NOT NULL));


--
-- Name: notifications_user_id_landlord_id_read_at_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_user_id_landlord_id_read_at_created_at_idx ON public.notifications USING btree (user_id, landlord_id, read_at, created_at);


--
-- Name: notifications_user_id_read_at_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_user_id_read_at_created_at_idx ON public.notifications USING btree (user_id, read_at, created_at);


--
-- Name: payment_events_event_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX payment_events_event_id_key ON public.payment_events USING btree (event_id);


--
-- Name: payment_events_provider_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX payment_events_provider_created_at_idx ON public.payment_events USING btree (provider, created_at);


--
-- Name: payments_invoice_id_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX payments_invoice_id_status_idx ON public.payments USING btree (invoice_id, status);


--
-- Name: payments_reference_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX payments_reference_key ON public.payments USING btree (reference);


--
-- Name: payout_accounts_landlord_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX payout_accounts_landlord_id_key ON public.payout_accounts USING btree (landlord_id);


--
-- Name: properties_amenities_gin_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX properties_amenities_gin_idx ON public.properties USING gin (amenities);


--
-- Name: properties_completed_at_updated_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX properties_completed_at_updated_at_idx ON public.properties USING btree (completed_at, updated_at);


--
-- Name: properties_landlord_id_archived_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX properties_landlord_id_archived_at_idx ON public.properties USING btree (landlord_id, archived_at);


--
-- Name: properties_ownership_doc_file_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX properties_ownership_doc_file_id_key ON public.properties USING btree (ownership_doc_file_id);


--
-- Name: properties_state_lga_city_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX properties_state_lga_city_idx ON public.properties USING btree (state, lga, city);


--
-- Name: properties_type_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX properties_type_idx ON public.properties USING btree (type);


--
-- Name: property_photos_file_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX property_photos_file_id_key ON public.property_photos USING btree (file_id);


--
-- Name: property_photos_property_id_position_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX property_photos_property_id_position_key ON public.property_photos USING btree (property_id, "position");


--
-- Name: purpose_tokens_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX purpose_tokens_user_id_idx ON public.purpose_tokens USING btree (user_id);


--
-- Name: receipts_number_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX receipts_number_key ON public.receipts USING btree (number);


--
-- Name: receipts_payment_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX receipts_payment_id_key ON public.receipts USING btree (payment_id);


--
-- Name: refresh_tokens_token_hash_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX refresh_tokens_token_hash_key ON public.refresh_tokens USING btree (token_hash);


--
-- Name: refresh_tokens_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX refresh_tokens_user_id_idx ON public.refresh_tokens USING btree (user_id);


--
-- Name: reminder_logs_invoice_id_offset_days_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX reminder_logs_invoice_id_offset_days_key ON public.reminder_logs USING btree (invoice_id, offset_days);


--
-- Name: renewal_offers_lease_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX renewal_offers_lease_id_key ON public.renewal_offers USING btree (lease_id);


--
-- Name: renewal_offers_one_open_per_tenancy; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX renewal_offers_one_open_per_tenancy ON public.renewal_offers USING btree (tenancy_id) WHERE (status = 'OPEN'::public."RenewalStatus");


--
-- Name: renewal_offers_status_respond_by_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX renewal_offers_status_respond_by_idx ON public.renewal_offers USING btree (status, respond_by);


--
-- Name: renewal_offers_tenancy_id_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX renewal_offers_tenancy_id_status_idx ON public.renewal_offers USING btree (tenancy_id, status);


--
-- Name: renewal_prompt_logs_tenancy_id_end_date_offset_days_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX renewal_prompt_logs_tenancy_id_end_date_offset_days_key ON public.renewal_prompt_logs USING btree (tenancy_id, end_date, offset_days);


--
-- Name: repair_events_repair_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX repair_events_repair_id_created_at_idx ON public.repair_events USING btree (repair_id, created_at);


--
-- Name: repair_photos_file_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX repair_photos_file_id_key ON public.repair_photos USING btree (file_id);


--
-- Name: repair_photos_repair_id_position_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX repair_photos_repair_id_position_idx ON public.repair_photos USING btree (repair_id, "position");


--
-- Name: repair_requests_tenancy_id_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX repair_requests_tenancy_id_status_idx ON public.repair_requests USING btree (tenancy_id, status);


--
-- Name: repair_requests_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX repair_requests_tenant_id_idx ON public.repair_requests USING btree (tenant_id);


--
-- Name: reports_one_open_per_listing; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX reports_one_open_per_listing ON public.reports USING btree (reporter_id, listing_id) WHERE ((status = 'OPEN'::public."ReportStatus") AND (listing_id IS NOT NULL));


--
-- Name: reports_one_open_per_user; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX reports_one_open_per_user ON public.reports USING btree (reporter_id, target_user_id) WHERE ((status = 'OPEN'::public."ReportStatus") AND (target_user_id IS NOT NULL));


--
-- Name: reports_reporter_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reports_reporter_id_created_at_idx ON public.reports USING btree (reporter_id, created_at);


--
-- Name: reports_status_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reports_status_created_at_idx ON public.reports USING btree (status, created_at);


--
-- Name: review_flags_review_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX review_flags_review_id_key ON public.review_flags USING btree (review_id);


--
-- Name: review_flags_status_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX review_flags_status_created_at_idx ON public.review_flags USING btree (status, created_at);


--
-- Name: reviews_author_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reviews_author_id_idx ON public.reviews USING btree (author_id);


--
-- Name: reviews_subject_id_revealed_at_is_hidden_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reviews_subject_id_revealed_at_is_hidden_idx ON public.reviews USING btree (subject_id, revealed_at, is_hidden);


--
-- Name: reviews_tenancy_id_author_role_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX reviews_tenancy_id_author_role_key ON public.reviews USING btree (tenancy_id, author_role);


--
-- Name: saved_listings_listing_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX saved_listings_listing_id_idx ON public.saved_listings USING btree (listing_id);


--
-- Name: saved_search_matches_saved_search_id_matched_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX saved_search_matches_saved_search_id_matched_at_idx ON public.saved_search_matches USING btree (saved_search_id, matched_at);


--
-- Name: saved_search_matches_saved_search_id_notified_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX saved_search_matches_saved_search_id_notified_at_idx ON public.saved_search_matches USING btree (saved_search_id, notified_at);


--
-- Name: saved_searches_action_token_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX saved_searches_action_token_key ON public.saved_searches USING btree (action_token);


--
-- Name: saved_searches_paused_at_frequency_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX saved_searches_paused_at_frequency_idx ON public.saved_searches USING btree (paused_at, frequency);


--
-- Name: saved_searches_user_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX saved_searches_user_id_created_at_idx ON public.saved_searches USING btree (user_id, created_at);


--
-- Name: signup_attempts_resume_token_hash_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX signup_attempts_resume_token_hash_key ON public.signup_attempts USING btree (resume_token_hash);


--
-- Name: signup_attempts_step_notify_email_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX signup_attempts_step_notify_email_idx ON public.signup_attempts USING btree (step, notify_email);


--
-- Name: signup_attempts_token_hash_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX signup_attempts_token_hash_key ON public.signup_attempts USING btree (token_hash);


--
-- Name: signup_attempts_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX signup_attempts_user_id_idx ON public.signup_attempts USING btree (user_id);


--
-- Name: support_messages_author_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX support_messages_author_id_created_at_idx ON public.support_messages USING btree (author_id, created_at);


--
-- Name: support_messages_thread_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX support_messages_thread_id_created_at_idx ON public.support_messages USING btree (thread_id, created_at);


--
-- Name: support_threads_one_open_per_user; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX support_threads_one_open_per_user ON public.support_threads USING btree (user_id) WHERE (status = 'OPEN'::public."SupportThreadStatus");


--
-- Name: support_threads_status_last_message_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX support_threads_status_last_message_at_idx ON public.support_threads USING btree (status, last_message_at);


--
-- Name: support_threads_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX support_threads_user_id_idx ON public.support_threads USING btree (user_id);


--
-- Name: tenancies_application_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tenancies_application_id_key ON public.tenancies USING btree (application_id);


--
-- Name: tenancies_landlord_id_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tenancies_landlord_id_status_idx ON public.tenancies USING btree (landlord_id, status);


--
-- Name: tenancies_one_open_per_unit; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tenancies_one_open_per_unit ON public.tenancies USING btree (unit_id) WHERE (status = ANY (ARRAY['OFFERED'::public."TenancyStatus", 'SIGNED'::public."TenancyStatus", 'ACTIVE'::public."TenancyStatus", 'ENDING'::public."TenancyStatus"]));


--
-- Name: tenancies_tenant_id_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tenancies_tenant_id_status_idx ON public.tenancies USING btree (tenant_id, status);


--
-- Name: tenancies_unit_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tenancies_unit_id_idx ON public.tenancies USING btree (unit_id);


--
-- Name: units_bedrooms_bathrooms_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX units_bedrooms_bathrooms_idx ON public.units USING btree (bedrooms, bathrooms);


--
-- Name: units_property_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX units_property_id_idx ON public.units USING btree (property_id);


--
-- Name: units_property_id_name_unarchived_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX units_property_id_name_unarchived_idx ON public.units USING btree (property_id, name) WHERE (archived_at IS NULL);


--
-- Name: units_unit_type_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX units_unit_type_idx ON public.units USING btree (unit_type);


--
-- Name: users_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX users_email_key ON public.users USING btree (email);


--
-- Name: users_nin_hash_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX users_nin_hash_idx ON public.users USING btree (nin_hash);


--
-- Name: users_nin_hash_role_live_uidx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX users_nin_hash_role_live_uidx ON public.users USING btree (nin_hash, role) WHERE ((nin_hash IS NOT NULL) AND (status <> 'ANONYMISED'::public."UserStatus"));


--
-- Name: verification_case_documents_case_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX verification_case_documents_case_id_idx ON public.verification_case_documents USING btree (case_id);


--
-- Name: verification_case_documents_file_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX verification_case_documents_file_id_key ON public.verification_case_documents USING btree (file_id);


--
-- Name: verification_case_events_case_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX verification_case_events_case_id_created_at_idx ON public.verification_case_events USING btree (case_id, created_at);


--
-- Name: verification_cases_type_status_opened_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX verification_cases_type_status_opened_at_idx ON public.verification_cases USING btree (type, status, opened_at);


--
-- Name: verification_cases_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX verification_cases_user_id_idx ON public.verification_cases USING btree (user_id);


--
-- Name: viewings_landlord_id_proposed_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX viewings_landlord_id_proposed_at_idx ON public.viewings USING btree (landlord_id, proposed_at);


--
-- Name: viewings_listing_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX viewings_listing_id_idx ON public.viewings USING btree (listing_id);


--
-- Name: viewings_one_open_per_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX viewings_one_open_per_tenant ON public.viewings USING btree (listing_id, tenant_id) WHERE (status = ANY (ARRAY['REQUESTED'::public."ViewingStatus", 'CONFIRMED'::public."ViewingStatus"]));


--
-- Name: viewings_tenant_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX viewings_tenant_id_created_at_idx ON public.viewings USING btree (tenant_id, created_at);


--
-- Name: appointment_proposals_branchId_status_proposedAt_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "appointment_proposals_branchId_status_proposedAt_idx" ON spanr.appointment_proposals USING btree ("branchId", status, "proposedAt");


--
-- Name: appointment_proposals_jobId_status_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "appointment_proposals_jobId_status_idx" ON spanr.appointment_proposals USING btree ("jobId", status);


--
-- Name: appointment_proposals_workshopId_status_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "appointment_proposals_workshopId_status_idx" ON spanr.appointment_proposals USING btree ("workshopId", status);


--
-- Name: audit_logs_entityType_entityId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "audit_logs_entityType_entityId_idx" ON spanr.audit_logs USING btree ("entityType", "entityId");


--
-- Name: branch_closures_branchId_date_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "branch_closures_branchId_date_key" ON spanr.branch_closures USING btree ("branchId", date);


--
-- Name: branch_closures_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "branch_closures_workshopId_idx" ON spanr.branch_closures USING btree ("workshopId");


--
-- Name: branches_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "branches_workshopId_idx" ON spanr.branches USING btree ("workshopId");


--
-- Name: customer_credits_paymentId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "customer_credits_paymentId_idx" ON spanr.customer_credits USING btree ("paymentId");


--
-- Name: customer_credits_workshopId_customerId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "customer_credits_workshopId_customerId_idx" ON spanr.customer_credits USING btree ("workshopId", "customerId");


--
-- Name: customer_notes_workshopId_customerId_createdAt_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "customer_notes_workshopId_customerId_createdAt_idx" ON spanr.customer_notes USING btree ("workshopId", "customerId", "createdAt");


--
-- Name: customer_workshop_relationships_customerId_workshopId_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "customer_workshop_relationships_customerId_workshopId_key" ON spanr.customer_workshop_relationships USING btree ("customerId", "workshopId");


--
-- Name: customer_workshop_relationships_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "customer_workshop_relationships_workshopId_idx" ON spanr.customer_workshop_relationships USING btree ("workshopId");


--
-- Name: customer_workshop_relationships_workshopId_status_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "customer_workshop_relationships_workshopId_status_idx" ON spanr.customer_workshop_relationships USING btree ("workshopId", status);


--
-- Name: customers_referralCode_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "customers_referralCode_key" ON spanr.customers USING btree ("referralCode");


--
-- Name: customers_userId_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "customers_userId_key" ON spanr.customers USING btree ("userId");


--
-- Name: delivery_trips_driverId_status_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "delivery_trips_driverId_status_idx" ON spanr.delivery_trips USING btree ("driverId", status);


--
-- Name: delivery_trips_jobId_leg_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "delivery_trips_jobId_leg_key" ON spanr.delivery_trips USING btree ("jobId", leg);


--
-- Name: delivery_trips_windowStart_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "delivery_trips_windowStart_idx" ON spanr.delivery_trips USING btree ("windowStart");


--
-- Name: delivery_trips_workshopId_status_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "delivery_trips_workshopId_status_idx" ON spanr.delivery_trips USING btree ("workshopId", status);


--
-- Name: fleet_accounts_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "fleet_accounts_workshopId_idx" ON spanr.fleet_accounts USING btree ("workshopId");


--
-- Name: invite_tokens_tokenHash_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "invite_tokens_tokenHash_key" ON spanr.invite_tokens USING btree ("tokenHash");


--
-- Name: invite_tokens_userId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "invite_tokens_userId_idx" ON spanr.invite_tokens USING btree ("userId");


--
-- Name: invoices_jobId_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "invoices_jobId_key" ON spanr.invoices USING btree ("jobId");


--
-- Name: invoices_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "invoices_workshopId_idx" ON spanr.invoices USING btree ("workshopId");


--
-- Name: invoices_workshopId_invoiceNumber_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "invoices_workshopId_invoiceNumber_key" ON spanr.invoices USING btree ("workshopId", "invoiceNumber");


--
-- Name: job_items_jobId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "job_items_jobId_idx" ON spanr.job_items USING btree ("jobId");


--
-- Name: job_items_quoteId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "job_items_quoteId_idx" ON spanr.job_items USING btree ("quoteId");


--
-- Name: job_items_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "job_items_workshopId_idx" ON spanr.job_items USING btree ("workshopId");


--
-- Name: job_notes_jobId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "job_notes_jobId_idx" ON spanr.job_notes USING btree ("jobId");


--
-- Name: job_notes_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "job_notes_workshopId_idx" ON spanr.job_notes USING btree ("workshopId");


--
-- Name: job_photos_jobId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "job_photos_jobId_idx" ON spanr.job_photos USING btree ("jobId");


--
-- Name: job_photos_tripId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "job_photos_tripId_idx" ON spanr.job_photos USING btree ("tripId");


--
-- Name: job_photos_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "job_photos_workshopId_idx" ON spanr.job_photos USING btree ("workshopId");


--
-- Name: job_timeline_jobId_createdAt_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "job_timeline_jobId_createdAt_idx" ON spanr.job_timeline USING btree ("jobId", "createdAt");


--
-- Name: job_timeline_jobId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "job_timeline_jobId_idx" ON spanr.job_timeline USING btree ("jobId");


--
-- Name: job_timeline_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "job_timeline_workshopId_idx" ON spanr.job_timeline USING btree ("workshopId");


--
-- Name: jobs_assignedTechnicianId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "jobs_assignedTechnicianId_idx" ON spanr.jobs USING btree ("assignedTechnicianId");


--
-- Name: jobs_comebackOfId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "jobs_comebackOfId_idx" ON spanr.jobs USING btree ("comebackOfId");


--
-- Name: jobs_customerId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "jobs_customerId_idx" ON spanr.jobs USING btree ("customerId");


--
-- Name: jobs_idempotencyKey_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "jobs_idempotencyKey_key" ON spanr.jobs USING btree ("idempotencyKey");


--
-- Name: jobs_pickupDriverId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "jobs_pickupDriverId_idx" ON spanr.jobs USING btree ("pickupDriverId");


--
-- Name: jobs_plannedTechnicianId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "jobs_plannedTechnicianId_idx" ON spanr.jobs USING btree ("plannedTechnicianId");


--
-- Name: jobs_vehicleId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "jobs_vehicleId_idx" ON spanr.jobs USING btree ("vehicleId");


--
-- Name: jobs_workshopId_branchId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "jobs_workshopId_branchId_idx" ON spanr.jobs USING btree ("workshopId", "branchId");


--
-- Name: jobs_workshopId_completedAt_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "jobs_workshopId_completedAt_idx" ON spanr.jobs USING btree ("workshopId", "completedAt");


--
-- Name: jobs_workshopId_createdAt_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "jobs_workshopId_createdAt_idx" ON spanr.jobs USING btree ("workshopId", "createdAt");


--
-- Name: jobs_workshopId_jobNumber_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "jobs_workshopId_jobNumber_key" ON spanr.jobs USING btree ("workshopId", "jobNumber");


--
-- Name: jobs_workshopId_status_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "jobs_workshopId_status_idx" ON spanr.jobs USING btree ("workshopId", status);


--
-- Name: leave_requests_staffId_fromDate_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "leave_requests_staffId_fromDate_idx" ON spanr.leave_requests USING btree ("staffId", "fromDate");


--
-- Name: leave_requests_workshopId_status_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "leave_requests_workshopId_status_idx" ON spanr.leave_requests USING btree ("workshopId", status);


--
-- Name: listing_reservations_listingId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "listing_reservations_listingId_idx" ON spanr.listing_reservations USING btree ("listingId");


--
-- Name: listing_reservations_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "listing_reservations_workshopId_idx" ON spanr.listing_reservations USING btree ("workshopId");


--
-- Name: listing_reservations_workshopId_status_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "listing_reservations_workshopId_status_idx" ON spanr.listing_reservations USING btree ("workshopId", status);


--
-- Name: loyalty_redemptions_customerId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "loyalty_redemptions_customerId_idx" ON spanr.loyalty_redemptions USING btree ("customerId");


--
-- Name: loyalty_redemptions_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "loyalty_redemptions_workshopId_idx" ON spanr.loyalty_redemptions USING btree ("workshopId");


--
-- Name: loyalty_rewards_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "loyalty_rewards_workshopId_idx" ON spanr.loyalty_rewards USING btree ("workshopId");


--
-- Name: loyalty_transactions_customerId_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "loyalty_transactions_customerId_workshopId_idx" ON spanr.loyalty_transactions USING btree ("customerId", "workshopId");


--
-- Name: notification_preferences_customerId_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "notification_preferences_customerId_key" ON spanr.notification_preferences USING btree ("customerId");


--
-- Name: notifications_userId_readAt_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "notifications_userId_readAt_idx" ON spanr.notifications USING btree ("userId", "readAt");


--
-- Name: otp_logs_phone_purpose_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX otp_logs_phone_purpose_idx ON spanr.otp_logs USING btree (phone, purpose);


--
-- Name: part_requests_jobId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "part_requests_jobId_idx" ON spanr.part_requests USING btree ("jobId");


--
-- Name: part_requests_workshopId_status_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "part_requests_workshopId_status_idx" ON spanr.part_requests USING btree ("workshopId", status);


--
-- Name: payments_idempotencyKey_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "payments_idempotencyKey_key" ON spanr.payments USING btree ("idempotencyKey");


--
-- Name: payments_jobId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "payments_jobId_idx" ON spanr.payments USING btree ("jobId");


--
-- Name: payments_providerRef_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "payments_providerRef_key" ON spanr.payments USING btree ("providerRef");


--
-- Name: payments_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "payments_workshopId_idx" ON spanr.payments USING btree ("workshopId");


--
-- Name: platform_admin_profiles_userId_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "platform_admin_profiles_userId_key" ON spanr.platform_admin_profiles USING btree ("userId");


--
-- Name: platform_audit_logs_actorId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "platform_audit_logs_actorId_idx" ON spanr.platform_audit_logs USING btree ("actorId");


--
-- Name: platform_audit_logs_createdAt_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "platform_audit_logs_createdAt_idx" ON spanr.platform_audit_logs USING btree ("createdAt");


--
-- Name: platform_audit_logs_targetType_targetId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "platform_audit_logs_targetType_targetId_idx" ON spanr.platform_audit_logs USING btree ("targetType", "targetId");


--
-- Name: quotes_jobId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "quotes_jobId_idx" ON spanr.quotes USING btree ("jobId");


--
-- Name: quotes_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "quotes_workshopId_idx" ON spanr.quotes USING btree ("workshopId");


--
-- Name: quotes_workshopId_quoteNumber_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "quotes_workshopId_quoteNumber_key" ON spanr.quotes USING btree ("workshopId", "quoteNumber");


--
-- Name: ratings_jobId_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "ratings_jobId_key" ON spanr.ratings USING btree ("jobId");


--
-- Name: ratings_technicianId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "ratings_technicianId_idx" ON spanr.ratings USING btree ("technicianId");


--
-- Name: ratings_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "ratings_workshopId_idx" ON spanr.ratings USING btree ("workshopId");


--
-- Name: referrals_referredId_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "referrals_referredId_key" ON spanr.referrals USING btree ("referredId");


--
-- Name: referrals_referrerId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "referrals_referrerId_idx" ON spanr.referrals USING btree ("referrerId");


--
-- Name: refresh_tokens_tokenHash_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "refresh_tokens_tokenHash_key" ON spanr.refresh_tokens USING btree ("tokenHash");


--
-- Name: refresh_tokens_userId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "refresh_tokens_userId_idx" ON spanr.refresh_tokens USING btree ("userId");


--
-- Name: sales_deposits_idempotencyKey_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "sales_deposits_idempotencyKey_key" ON spanr.sales_deposits USING btree ("idempotencyKey");


--
-- Name: sales_deposits_reservationId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "sales_deposits_reservationId_idx" ON spanr.sales_deposits USING btree ("reservationId");


--
-- Name: sales_deposits_workshopId_createdAt_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "sales_deposits_workshopId_createdAt_idx" ON spanr.sales_deposits USING btree ("workshopId", "createdAt");


--
-- Name: sales_lead_activities_leadId_createdAt_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "sales_lead_activities_leadId_createdAt_idx" ON spanr.sales_lead_activities USING btree ("leadId", "createdAt");


--
-- Name: sales_leads_listingId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "sales_leads_listingId_idx" ON spanr.sales_leads USING btree ("listingId");


--
-- Name: sales_leads_workshopId_assignedToId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "sales_leads_workshopId_assignedToId_idx" ON spanr.sales_leads USING btree ("workshopId", "assignedToId");


--
-- Name: sales_leads_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "sales_leads_workshopId_idx" ON spanr.sales_leads USING btree ("workshopId");


--
-- Name: scheduler_runs_ranAt_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "scheduler_runs_ranAt_idx" ON spanr.scheduler_runs USING btree ("ranAt");


--
-- Name: service_templates_key_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX service_templates_key_key ON spanr.service_templates USING btree (key);


--
-- Name: services_templateId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "services_templateId_idx" ON spanr.services USING btree ("templateId");


--
-- Name: services_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "services_workshopId_idx" ON spanr.services USING btree ("workshopId");


--
-- Name: shift_clocks_staffId_startedAt_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "shift_clocks_staffId_startedAt_idx" ON spanr.shift_clocks USING btree ("staffId", "startedAt");


--
-- Name: shift_clocks_workshopId_startedAt_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "shift_clocks_workshopId_startedAt_idx" ON spanr.shift_clocks USING btree ("workshopId", "startedAt");


--
-- Name: staff_profiles_branchId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "staff_profiles_branchId_idx" ON spanr.staff_profiles USING btree ("branchId");


--
-- Name: staff_profiles_userId_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "staff_profiles_userId_key" ON spanr.staff_profiles USING btree ("userId");


--
-- Name: staff_profiles_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "staff_profiles_workshopId_idx" ON spanr.staff_profiles USING btree ("workshopId");


--
-- Name: staff_shifts_branchId_date_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "staff_shifts_branchId_date_idx" ON spanr.staff_shifts USING btree ("branchId", date);


--
-- Name: staff_shifts_staffId_date_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "staff_shifts_staffId_date_key" ON spanr.staff_shifts USING btree ("staffId", date);


--
-- Name: staff_shifts_workshopId_date_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "staff_shifts_workshopId_date_idx" ON spanr.staff_shifts USING btree ("workshopId", date);


--
-- Name: technician_stats_staffProfileId_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "technician_stats_staffProfileId_key" ON spanr.technician_stats USING btree ("staffProfileId");


--
-- Name: technician_stats_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "technician_stats_workshopId_idx" ON spanr.technician_stats USING btree ("workshopId");


--
-- Name: trip_events_tripId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "trip_events_tripId_idx" ON spanr.trip_events USING btree ("tripId");


--
-- Name: users_email_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX users_email_key ON spanr.users USING btree (email);


--
-- Name: users_phone_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX users_phone_key ON spanr.users USING btree (phone);


--
-- Name: users_userType_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "users_userType_idx" ON spanr.users USING btree ("userType");


--
-- Name: vehicle_edit_logs_vehicleId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "vehicle_edit_logs_vehicleId_idx" ON spanr.vehicle_edit_logs USING btree ("vehicleId");


--
-- Name: vehicle_handovers_driverId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "vehicle_handovers_driverId_idx" ON spanr.vehicle_handovers USING btree ("driverId");


--
-- Name: vehicle_handovers_jobId_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "vehicle_handovers_jobId_key" ON spanr.vehicle_handovers USING btree ("jobId");


--
-- Name: vehicle_handovers_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "vehicle_handovers_workshopId_idx" ON spanr.vehicle_handovers USING btree ("workshopId");


--
-- Name: vehicle_image_cache_key_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX vehicle_image_cache_key_key ON spanr.vehicle_image_cache USING btree (key);


--
-- Name: vehicle_listings_vehicleId_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "vehicle_listings_vehicleId_key" ON spanr.vehicle_listings USING btree ("vehicleId");


--
-- Name: vehicle_listings_workshopId_status_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "vehicle_listings_workshopId_status_idx" ON spanr.vehicle_listings USING btree ("workshopId", status);


--
-- Name: vehicle_share_consents_vehicleId_workshopId_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "vehicle_share_consents_vehicleId_workshopId_key" ON spanr.vehicle_share_consents USING btree ("vehicleId", "workshopId");


--
-- Name: vehicle_share_consents_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "vehicle_share_consents_workshopId_idx" ON spanr.vehicle_share_consents USING btree ("workshopId");


--
-- Name: vehicles_customerId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "vehicles_customerId_idx" ON spanr.vehicles USING btree ("customerId");


--
-- Name: vehicles_customerId_plateNumber_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "vehicles_customerId_plateNumber_key" ON spanr.vehicles USING btree ("customerId", "plateNumber");


--
-- Name: vehicles_plateKey_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "vehicles_plateKey_idx" ON spanr.vehicles USING btree ("plateKey");


--
-- Name: workshop_cancellation_policies_workshopId_atOrBeforeStatus_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "workshop_cancellation_policies_workshopId_atOrBeforeStatus_key" ON spanr.workshop_cancellation_policies USING btree ("workshopId", "atOrBeforeStatus");


--
-- Name: workshop_leads_status_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX workshop_leads_status_idx ON spanr.workshop_leads USING btree (status);


--
-- Name: workshop_photos_workshopId_idx; Type: INDEX; Schema: spanr; Owner: -
--

CREATE INDEX "workshop_photos_workshopId_idx" ON spanr.workshop_photos USING btree ("workshopId");


--
-- Name: workshops_joinCode_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "workshops_joinCode_key" ON spanr.workshops USING btree ("joinCode");


--
-- Name: workshops_leadId_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "workshops_leadId_key" ON spanr.workshops USING btree ("leadId");


--
-- Name: workshops_publicCode_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX "workshops_publicCode_key" ON spanr.workshops USING btree ("publicCode");


--
-- Name: workshops_slug_key; Type: INDEX; Schema: spanr; Owner: -
--

CREATE UNIQUE INDEX workshops_slug_key ON spanr.workshops USING btree (slug);


--
-- Name: applications applications_decided_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_decided_by_id_fkey FOREIGN KEY (decided_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: applications applications_landlord_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_landlord_id_fkey FOREIGN KEY (landlord_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: applications applications_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: applications applications_recommended_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_recommended_by_id_fkey FOREIGN KEY (recommended_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: applications applications_shortlisted_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_shortlisted_by_id_fkey FOREIGN KEY (shortlisted_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: applications applications_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: approval_requests approval_requests_landlord_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approval_requests
    ADD CONSTRAINT approval_requests_landlord_id_fkey FOREIGN KEY (landlord_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: approval_requests approval_requests_manager_access_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approval_requests
    ADD CONSTRAINT approval_requests_manager_access_id_fkey FOREIGN KEY (manager_access_id) REFERENCES public.manager_access(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: approval_requests approval_requests_manager_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approval_requests
    ADD CONSTRAINT approval_requests_manager_user_id_fkey FOREIGN KEY (manager_user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: chat_messages chat_messages_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE SET NULL;


--
-- Name: chat_messages chat_messages_receiver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_receiver_id_fkey FOREIGN KEY (receiver_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: chat_messages chat_messages_sender_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: conversation_reads conversation_reads_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversation_reads
    ADD CONSTRAINT conversation_reads_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: conversation_reads conversation_reads_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversation_reads
    ADD CONSTRAINT conversation_reads_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: conversations conversations_landlord_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_landlord_id_fkey FOREIGN KEY (landlord_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: conversations conversations_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: conversations conversations_tenancy_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_tenancy_id_fkey FOREIGN KEY (tenancy_id) REFERENCES public.tenancies(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: conversations conversations_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: files files_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.files
    ADD CONSTRAINT files_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: idempotency_keys idempotency_keys_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.idempotency_keys
    ADD CONSTRAINT idempotency_keys_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: invoice_lines invoice_lines_invoice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoice_lines
    ADD CONSTRAINT invoice_lines_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES public.invoices(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: invoices invoices_tenancy_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_tenancy_id_fkey FOREIGN KEY (tenancy_id) REFERENCES public.tenancies(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: landlord_profiles landlord_profiles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landlord_profiles
    ADD CONSTRAINT landlord_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: leases leases_application_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leases
    ADD CONSTRAINT leases_application_id_fkey FOREIGN KEY (application_id) REFERENCES public.property_applications(id) ON DELETE SET NULL;


--
-- Name: leases leases_landlord_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leases
    ADD CONSTRAINT leases_landlord_id_fkey FOREIGN KEY (landlord_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: leases leases_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leases
    ADD CONSTRAINT leases_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE RESTRICT;


--
-- Name: leases leases_tenancy_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leases
    ADD CONSTRAINT leases_tenancy_id_fkey FOREIGN KEY (tenancy_id) REFERENCES public.tenancies(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: leases leases_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leases
    ADD CONSTRAINT leases_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: listing_approval_queue listing_approval_queue_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_approval_queue
    ADD CONSTRAINT listing_approval_queue_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;


--
-- Name: listing_approval_queue listing_approval_queue_submitted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_approval_queue
    ADD CONSTRAINT listing_approval_queue_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: listing_false_alarms listing_false_alarms_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_false_alarms
    ADD CONSTRAINT listing_false_alarms_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: listing_views listing_views_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listing_views
    ADD CONSTRAINT listing_views_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: listings listings_landlord_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listings
    ADD CONSTRAINT listings_landlord_id_fkey FOREIGN KEY (landlord_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: listings listings_reviewed_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listings
    ADD CONSTRAINT listings_reviewed_by_id_fkey FOREIGN KEY (reviewed_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: listings listings_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.listings
    ADD CONSTRAINT listings_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES public.units(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: maintenance_requests maintenance_requests_lease_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance_requests
    ADD CONSTRAINT maintenance_requests_lease_id_fkey FOREIGN KEY (lease_id) REFERENCES public.leases(id) ON DELETE SET NULL;


--
-- Name: maintenance_requests maintenance_requests_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance_requests
    ADD CONSTRAINT maintenance_requests_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;


--
-- Name: maintenance_requests maintenance_requests_reported_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance_requests
    ADD CONSTRAINT maintenance_requests_reported_by_fkey FOREIGN KEY (reported_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: maintenance_requests maintenance_requests_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance_requests
    ADD CONSTRAINT maintenance_requests_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: manager_access manager_access_landlord_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manager_access
    ADD CONSTRAINT manager_access_landlord_id_fkey FOREIGN KEY (landlord_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: manager_access manager_access_manager_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manager_access
    ADD CONSTRAINT manager_access_manager_user_id_fkey FOREIGN KEY (manager_user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: manager_property_scopes manager_property_scopes_manager_access_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manager_property_scopes
    ADD CONSTRAINT manager_property_scopes_manager_access_id_fkey FOREIGN KEY (manager_access_id) REFERENCES public.manager_access(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: manager_property_scopes manager_property_scopes_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manager_property_scopes
    ADD CONSTRAINT manager_property_scopes_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: messages messages_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: messages messages_sender_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: move_out_deductions move_out_deductions_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.move_out_deductions
    ADD CONSTRAINT move_out_deductions_record_id_fkey FOREIGN KEY (record_id) REFERENCES public.move_out_records(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: move_out_photos move_out_photos_file_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.move_out_photos
    ADD CONSTRAINT move_out_photos_file_id_fkey FOREIGN KEY (file_id) REFERENCES public.files(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: move_out_photos move_out_photos_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.move_out_photos
    ADD CONSTRAINT move_out_photos_record_id_fkey FOREIGN KEY (record_id) REFERENCES public.move_out_records(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: move_out_records move_out_records_recorded_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.move_out_records
    ADD CONSTRAINT move_out_records_recorded_by_id_fkey FOREIGN KEY (recorded_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: move_out_records move_out_records_resolved_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.move_out_records
    ADD CONSTRAINT move_out_records_resolved_by_id_fkey FOREIGN KEY (resolved_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: move_out_records move_out_records_tenancy_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.move_out_records
    ADD CONSTRAINT move_out_records_tenancy_id_fkey FOREIGN KEY (tenancy_id) REFERENCES public.tenancies(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: nin_lookup_logs nin_lookup_logs_attempt_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.nin_lookup_logs
    ADD CONSTRAINT nin_lookup_logs_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES public.signup_attempts(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: payments payments_confirmed_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_confirmed_by_id_fkey FOREIGN KEY (confirmed_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: payments payments_invoice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES public.invoices(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: payments payments_proof_file_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_proof_file_id_fkey FOREIGN KEY (proof_file_id) REFERENCES public.files(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: payout_accounts payout_accounts_landlord_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payout_accounts
    ADD CONSTRAINT payout_accounts_landlord_id_fkey FOREIGN KEY (landlord_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: properties properties_landlord_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.properties
    ADD CONSTRAINT properties_landlord_id_fkey FOREIGN KEY (landlord_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: properties properties_ownership_doc_file_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.properties
    ADD CONSTRAINT properties_ownership_doc_file_id_fkey FOREIGN KEY (ownership_doc_file_id) REFERENCES public.files(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: property_amenities property_amenities_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_amenities
    ADD CONSTRAINT property_amenities_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;


--
-- Name: property_applications property_applications_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_applications
    ADD CONSTRAINT property_applications_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;


--
-- Name: property_applications property_applications_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_applications
    ADD CONSTRAINT property_applications_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: property_blocks property_blocks_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_blocks
    ADD CONSTRAINT property_blocks_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;


--
-- Name: property_inspections property_inspections_application_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_inspections
    ADD CONSTRAINT property_inspections_application_id_fkey FOREIGN KEY (application_id) REFERENCES public.property_applications(id) ON DELETE SET NULL;


--
-- Name: property_inspections property_inspections_landlord_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_inspections
    ADD CONSTRAINT property_inspections_landlord_id_fkey FOREIGN KEY (landlord_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: property_inspections property_inspections_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_inspections
    ADD CONSTRAINT property_inspections_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;


--
-- Name: property_inspections property_inspections_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_inspections
    ADD CONSTRAINT property_inspections_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: property_photos property_photos_file_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_photos
    ADD CONSTRAINT property_photos_file_id_fkey FOREIGN KEY (file_id) REFERENCES public.files(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: property_photos property_photos_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_photos
    ADD CONSTRAINT property_photos_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: property_units property_units_block_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_units
    ADD CONSTRAINT property_units_block_id_fkey FOREIGN KEY (block_id) REFERENCES public.property_blocks(id) ON DELETE SET NULL;


--
-- Name: property_units property_units_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.property_units
    ADD CONSTRAINT property_units_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;


--
-- Name: purpose_tokens purpose_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purpose_tokens
    ADD CONSTRAINT purpose_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: ratings ratings_lease_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ratings
    ADD CONSTRAINT ratings_lease_id_fkey FOREIGN KEY (lease_id) REFERENCES public.leases(id) ON DELETE SET NULL;


--
-- Name: ratings ratings_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ratings
    ADD CONSTRAINT ratings_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE SET NULL;


--
-- Name: ratings ratings_ratee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ratings
    ADD CONSTRAINT ratings_ratee_id_fkey FOREIGN KEY (ratee_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: ratings ratings_rater_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ratings
    ADD CONSTRAINT ratings_rater_id_fkey FOREIGN KEY (rater_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: receipts receipts_payment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.receipts
    ADD CONSTRAINT receipts_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES public.payments(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: refresh_tokens refresh_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: reminder_logs reminder_logs_invoice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reminder_logs
    ADD CONSTRAINT reminder_logs_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES public.invoices(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: renewal_offers renewal_offers_created_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.renewal_offers
    ADD CONSTRAINT renewal_offers_created_by_id_fkey FOREIGN KEY (created_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: renewal_offers renewal_offers_lease_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.renewal_offers
    ADD CONSTRAINT renewal_offers_lease_id_fkey FOREIGN KEY (lease_id) REFERENCES public.leases(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: renewal_offers renewal_offers_tenancy_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.renewal_offers
    ADD CONSTRAINT renewal_offers_tenancy_id_fkey FOREIGN KEY (tenancy_id) REFERENCES public.tenancies(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: renewal_prompt_logs renewal_prompt_logs_tenancy_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.renewal_prompt_logs
    ADD CONSTRAINT renewal_prompt_logs_tenancy_id_fkey FOREIGN KEY (tenancy_id) REFERENCES public.tenancies(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: rent_invoices rent_invoices_application_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rent_invoices
    ADD CONSTRAINT rent_invoices_application_id_fkey FOREIGN KEY (application_id) REFERENCES public.property_applications(id) ON DELETE CASCADE;


--
-- Name: rent_invoices rent_invoices_landlord_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rent_invoices
    ADD CONSTRAINT rent_invoices_landlord_id_fkey FOREIGN KEY (landlord_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: rent_invoices rent_invoices_lease_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rent_invoices
    ADD CONSTRAINT rent_invoices_lease_id_fkey FOREIGN KEY (lease_id) REFERENCES public.leases(id) ON DELETE CASCADE;


--
-- Name: rent_invoices rent_invoices_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rent_invoices
    ADD CONSTRAINT rent_invoices_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;


--
-- Name: rent_invoices rent_invoices_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rent_invoices
    ADD CONSTRAINT rent_invoices_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: rent_payments rent_payments_application_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rent_payments
    ADD CONSTRAINT rent_payments_application_id_fkey FOREIGN KEY (application_id) REFERENCES public.property_applications(id) ON DELETE CASCADE;


--
-- Name: rent_payments rent_payments_invoice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rent_payments
    ADD CONSTRAINT rent_payments_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES public.rent_invoices(id) ON DELETE SET NULL;


--
-- Name: rent_payments rent_payments_lease_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rent_payments
    ADD CONSTRAINT rent_payments_lease_id_fkey FOREIGN KEY (lease_id) REFERENCES public.leases(id) ON DELETE CASCADE;


--
-- Name: rent_payments rent_payments_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rent_payments
    ADD CONSTRAINT rent_payments_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;


--
-- Name: rent_payments rent_payments_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rent_payments
    ADD CONSTRAINT rent_payments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: repair_events repair_events_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repair_events
    ADD CONSTRAINT repair_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: repair_events repair_events_on_behalf_of_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repair_events
    ADD CONSTRAINT repair_events_on_behalf_of_id_fkey FOREIGN KEY (on_behalf_of_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: repair_events repair_events_repair_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repair_events
    ADD CONSTRAINT repair_events_repair_id_fkey FOREIGN KEY (repair_id) REFERENCES public.repair_requests(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: repair_photos repair_photos_file_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repair_photos
    ADD CONSTRAINT repair_photos_file_id_fkey FOREIGN KEY (file_id) REFERENCES public.files(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: repair_photos repair_photos_repair_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repair_photos
    ADD CONSTRAINT repair_photos_repair_id_fkey FOREIGN KEY (repair_id) REFERENCES public.repair_requests(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: repair_requests repair_requests_tenancy_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repair_requests
    ADD CONSTRAINT repair_requests_tenancy_id_fkey FOREIGN KEY (tenancy_id) REFERENCES public.tenancies(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: repair_requests repair_requests_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repair_requests
    ADD CONSTRAINT repair_requests_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: reports reports_closed_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_closed_by_id_fkey FOREIGN KEY (closed_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: reports reports_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: reports reports_reporter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_reporter_id_fkey FOREIGN KEY (reporter_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: reports reports_target_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_target_user_id_fkey FOREIGN KEY (target_user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: review_flags review_flags_decided_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_flags
    ADD CONSTRAINT review_flags_decided_by_id_fkey FOREIGN KEY (decided_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: review_flags review_flags_flagger_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_flags
    ADD CONSTRAINT review_flags_flagger_id_fkey FOREIGN KEY (flagger_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: review_flags review_flags_review_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_flags
    ADD CONSTRAINT review_flags_review_id_fkey FOREIGN KEY (review_id) REFERENCES public.reviews(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: reviews reviews_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: reviews reviews_subject_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: reviews reviews_tenancy_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_tenancy_id_fkey FOREIGN KEY (tenancy_id) REFERENCES public.tenancies(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: saved_listings saved_listings_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_listings
    ADD CONSTRAINT saved_listings_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: saved_listings saved_listings_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_listings
    ADD CONSTRAINT saved_listings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: saved_properties saved_properties_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_properties
    ADD CONSTRAINT saved_properties_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;


--
-- Name: saved_properties saved_properties_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_properties
    ADD CONSTRAINT saved_properties_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: saved_search_matches saved_search_matches_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_search_matches
    ADD CONSTRAINT saved_search_matches_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: saved_search_matches saved_search_matches_saved_search_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_search_matches
    ADD CONSTRAINT saved_search_matches_saved_search_id_fkey FOREIGN KEY (saved_search_id) REFERENCES public.saved_searches(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: saved_searches saved_searches_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_searches
    ADD CONSTRAINT saved_searches_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: signup_attempts signup_attempts_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.signup_attempts
    ADD CONSTRAINT signup_attempts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: support_messages support_messages_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_messages
    ADD CONSTRAINT support_messages_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: support_messages support_messages_thread_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_messages
    ADD CONSTRAINT support_messages_thread_id_fkey FOREIGN KEY (thread_id) REFERENCES public.support_threads(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: support_messages support_messages_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_messages
    ADD CONSTRAINT support_messages_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: support_threads support_threads_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_threads
    ADD CONSTRAINT support_threads_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: tenancies tenancies_application_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenancies
    ADD CONSTRAINT tenancies_application_id_fkey FOREIGN KEY (application_id) REFERENCES public.applications(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: tenancies tenancies_cancelled_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenancies
    ADD CONSTRAINT tenancies_cancelled_by_id_fkey FOREIGN KEY (cancelled_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: tenancies tenancies_landlord_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenancies
    ADD CONSTRAINT tenancies_landlord_id_fkey FOREIGN KEY (landlord_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: tenancies tenancies_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenancies
    ADD CONSTRAINT tenancies_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: tenancies tenancies_move_in_confirmed_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenancies
    ADD CONSTRAINT tenancies_move_in_confirmed_by_id_fkey FOREIGN KEY (move_in_confirmed_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: tenancies tenancies_notice_given_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenancies
    ADD CONSTRAINT tenancies_notice_given_by_id_fkey FOREIGN KEY (notice_given_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: tenancies tenancies_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenancies
    ADD CONSTRAINT tenancies_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: tenancies tenancies_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenancies
    ADD CONSTRAINT tenancies_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES public.units(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: tenant_profiles tenant_profiles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant_profiles
    ADD CONSTRAINT tenant_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: units units_property_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.units
    ADD CONSTRAINT units_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: verification_case_documents verification_case_documents_case_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_case_documents
    ADD CONSTRAINT verification_case_documents_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.verification_cases(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: verification_case_documents verification_case_documents_file_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_case_documents
    ADD CONSTRAINT verification_case_documents_file_id_fkey FOREIGN KEY (file_id) REFERENCES public.files(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: verification_case_events verification_case_events_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_case_events
    ADD CONSTRAINT verification_case_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: verification_case_events verification_case_events_case_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_case_events
    ADD CONSTRAINT verification_case_events_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.verification_cases(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: verification_cases verification_cases_attempt_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_cases
    ADD CONSTRAINT verification_cases_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES public.signup_attempts(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: verification_cases verification_cases_decided_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_cases
    ADD CONSTRAINT verification_cases_decided_by_id_fkey FOREIGN KEY (decided_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: verification_cases verification_cases_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_cases
    ADD CONSTRAINT verification_cases_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: viewings viewings_cancelled_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.viewings
    ADD CONSTRAINT viewings_cancelled_by_id_fkey FOREIGN KEY (cancelled_by_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: viewings viewings_landlord_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.viewings
    ADD CONSTRAINT viewings_landlord_id_fkey FOREIGN KEY (landlord_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: viewings viewings_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.viewings
    ADD CONSTRAINT viewings_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: viewings viewings_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.viewings
    ADD CONSTRAINT viewings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: appointment_proposals appointment_proposals_branchId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.appointment_proposals
    ADD CONSTRAINT "appointment_proposals_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES spanr.branches(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: appointment_proposals appointment_proposals_jobId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.appointment_proposals
    ADD CONSTRAINT "appointment_proposals_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: appointment_proposals appointment_proposals_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.appointment_proposals
    ADD CONSTRAINT "appointment_proposals_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: audit_logs audit_logs_actorId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.audit_logs
    ADD CONSTRAINT "audit_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES spanr.users(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: branch_closures branch_closures_branchId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.branch_closures
    ADD CONSTRAINT "branch_closures_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES spanr.branches(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: branch_closures branch_closures_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.branch_closures
    ADD CONSTRAINT "branch_closures_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: branches branches_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.branches
    ADD CONSTRAINT "branches_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: customer_credits customer_credits_customerId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.customer_credits
    ADD CONSTRAINT "customer_credits_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: customer_credits customer_credits_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.customer_credits
    ADD CONSTRAINT "customer_credits_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: customer_notes customer_notes_customerId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.customer_notes
    ADD CONSTRAINT "customer_notes_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: customer_notes customer_notes_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.customer_notes
    ADD CONSTRAINT "customer_notes_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: customer_workshop_relationships customer_workshop_relationships_customerId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.customer_workshop_relationships
    ADD CONSTRAINT "customer_workshop_relationships_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: customer_workshop_relationships customer_workshop_relationships_firstBranchId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.customer_workshop_relationships
    ADD CONSTRAINT "customer_workshop_relationships_firstBranchId_fkey" FOREIGN KEY ("firstBranchId") REFERENCES spanr.branches(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: customer_workshop_relationships customer_workshop_relationships_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.customer_workshop_relationships
    ADD CONSTRAINT "customer_workshop_relationships_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: customers customers_referredById_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.customers
    ADD CONSTRAINT "customers_referredById_fkey" FOREIGN KEY ("referredById") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: customers customers_userId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.customers
    ADD CONSTRAINT "customers_userId_fkey" FOREIGN KEY ("userId") REFERENCES spanr.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: delivery_trips delivery_trips_driverId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.delivery_trips
    ADD CONSTRAINT "delivery_trips_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES spanr.staff_profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: delivery_trips delivery_trips_jobId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.delivery_trips
    ADD CONSTRAINT "delivery_trips_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: delivery_trips delivery_trips_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.delivery_trips
    ADD CONSTRAINT "delivery_trips_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: fleet_accounts fleet_accounts_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.fleet_accounts
    ADD CONSTRAINT "fleet_accounts_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: invite_tokens invite_tokens_userId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.invite_tokens
    ADD CONSTRAINT "invite_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES spanr.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: invoices invoices_jobId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.invoices
    ADD CONSTRAINT "invoices_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: invoices invoices_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.invoices
    ADD CONSTRAINT "invoices_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: job_items job_items_jobId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_items
    ADD CONSTRAINT "job_items_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: job_items job_items_quoteId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_items
    ADD CONSTRAINT "job_items_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES spanr.quotes(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: job_items job_items_serviceId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_items
    ADD CONSTRAINT "job_items_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES spanr.services(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: job_items job_items_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_items
    ADD CONSTRAINT "job_items_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: job_notes job_notes_authorId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_notes
    ADD CONSTRAINT "job_notes_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES spanr.users(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: job_notes job_notes_jobId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_notes
    ADD CONSTRAINT "job_notes_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: job_notes job_notes_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_notes
    ADD CONSTRAINT "job_notes_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: job_photos job_photos_jobId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_photos
    ADD CONSTRAINT "job_photos_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: job_photos job_photos_jobItemId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_photos
    ADD CONSTRAINT "job_photos_jobItemId_fkey" FOREIGN KEY ("jobItemId") REFERENCES spanr.job_items(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: job_photos job_photos_tripId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_photos
    ADD CONSTRAINT "job_photos_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES spanr.delivery_trips(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: job_photos job_photos_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_photos
    ADD CONSTRAINT "job_photos_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: job_timeline job_timeline_jobId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_timeline
    ADD CONSTRAINT "job_timeline_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: job_timeline job_timeline_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.job_timeline
    ADD CONSTRAINT "job_timeline_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: jobs jobs_assignedTechnicianId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.jobs
    ADD CONSTRAINT "jobs_assignedTechnicianId_fkey" FOREIGN KEY ("assignedTechnicianId") REFERENCES spanr.staff_profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: jobs jobs_branchId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.jobs
    ADD CONSTRAINT "jobs_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES spanr.branches(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: jobs jobs_comebackOfId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.jobs
    ADD CONSTRAINT "jobs_comebackOfId_fkey" FOREIGN KEY ("comebackOfId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: jobs jobs_customerId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.jobs
    ADD CONSTRAINT "jobs_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: jobs jobs_pickupDriverId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.jobs
    ADD CONSTRAINT "jobs_pickupDriverId_fkey" FOREIGN KEY ("pickupDriverId") REFERENCES spanr.staff_profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: jobs jobs_plannedTechnicianId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.jobs
    ADD CONSTRAINT "jobs_plannedTechnicianId_fkey" FOREIGN KEY ("plannedTechnicianId") REFERENCES spanr.staff_profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: jobs jobs_vehicleId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.jobs
    ADD CONSTRAINT "jobs_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES spanr.vehicles(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: jobs jobs_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.jobs
    ADD CONSTRAINT "jobs_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: leave_requests leave_requests_staffId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.leave_requests
    ADD CONSTRAINT "leave_requests_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES spanr.staff_profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: leave_requests leave_requests_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.leave_requests
    ADD CONSTRAINT "leave_requests_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: listing_reservations listing_reservations_customerId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.listing_reservations
    ADD CONSTRAINT "listing_reservations_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: listing_reservations listing_reservations_leadId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.listing_reservations
    ADD CONSTRAINT "listing_reservations_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES spanr.sales_leads(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: listing_reservations listing_reservations_listingId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.listing_reservations
    ADD CONSTRAINT "listing_reservations_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES spanr.vehicle_listings(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: listing_reservations listing_reservations_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.listing_reservations
    ADD CONSTRAINT "listing_reservations_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: loyalty_redemptions loyalty_redemptions_customerId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.loyalty_redemptions
    ADD CONSTRAINT "loyalty_redemptions_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: loyalty_redemptions loyalty_redemptions_rewardId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.loyalty_redemptions
    ADD CONSTRAINT "loyalty_redemptions_rewardId_fkey" FOREIGN KEY ("rewardId") REFERENCES spanr.loyalty_rewards(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: loyalty_redemptions loyalty_redemptions_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.loyalty_redemptions
    ADD CONSTRAINT "loyalty_redemptions_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: loyalty_rewards loyalty_rewards_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.loyalty_rewards
    ADD CONSTRAINT "loyalty_rewards_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: loyalty_transactions loyalty_transactions_customerId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.loyalty_transactions
    ADD CONSTRAINT "loyalty_transactions_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: loyalty_transactions loyalty_transactions_jobId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.loyalty_transactions
    ADD CONSTRAINT "loyalty_transactions_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: loyalty_transactions loyalty_transactions_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.loyalty_transactions
    ADD CONSTRAINT "loyalty_transactions_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: notification_preferences notification_preferences_customerId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.notification_preferences
    ADD CONSTRAINT "notification_preferences_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: otp_logs otp_logs_userId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.otp_logs
    ADD CONSTRAINT "otp_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES spanr.users(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: part_requests part_requests_jobId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.part_requests
    ADD CONSTRAINT "part_requests_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: part_requests part_requests_jobItemId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.part_requests
    ADD CONSTRAINT "part_requests_jobItemId_fkey" FOREIGN KEY ("jobItemId") REFERENCES spanr.job_items(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: part_requests part_requests_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.part_requests
    ADD CONSTRAINT "part_requests_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: payments payments_jobId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.payments
    ADD CONSTRAINT "payments_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: payments payments_refundOfId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.payments
    ADD CONSTRAINT "payments_refundOfId_fkey" FOREIGN KEY ("refundOfId") REFERENCES spanr.payments(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: payments payments_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.payments
    ADD CONSTRAINT "payments_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: platform_admin_profiles platform_admin_profiles_userId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.platform_admin_profiles
    ADD CONSTRAINT "platform_admin_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES spanr.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: quotes quotes_jobId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.quotes
    ADD CONSTRAINT "quotes_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: quotes quotes_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.quotes
    ADD CONSTRAINT "quotes_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: ratings ratings_customerId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.ratings
    ADD CONSTRAINT "ratings_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: ratings ratings_jobId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.ratings
    ADD CONSTRAINT "ratings_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: ratings ratings_technicianId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.ratings
    ADD CONSTRAINT "ratings_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES spanr.staff_profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: ratings ratings_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.ratings
    ADD CONSTRAINT "ratings_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: referrals referrals_referredId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.referrals
    ADD CONSTRAINT "referrals_referredId_fkey" FOREIGN KEY ("referredId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: referrals referrals_referrerId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.referrals
    ADD CONSTRAINT "referrals_referrerId_fkey" FOREIGN KEY ("referrerId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: refresh_tokens refresh_tokens_userId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.refresh_tokens
    ADD CONSTRAINT "refresh_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES spanr.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: sales_deposits sales_deposits_reservationId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.sales_deposits
    ADD CONSTRAINT "sales_deposits_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES spanr.listing_reservations(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: sales_deposits sales_deposits_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.sales_deposits
    ADD CONSTRAINT "sales_deposits_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: sales_lead_activities sales_lead_activities_leadId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.sales_lead_activities
    ADD CONSTRAINT "sales_lead_activities_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES spanr.sales_leads(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: sales_lead_activities sales_lead_activities_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.sales_lead_activities
    ADD CONSTRAINT "sales_lead_activities_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: sales_leads sales_leads_assignedToId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.sales_leads
    ADD CONSTRAINT "sales_leads_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES spanr.staff_profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: sales_leads sales_leads_customerId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.sales_leads
    ADD CONSTRAINT "sales_leads_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: sales_leads sales_leads_listingId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.sales_leads
    ADD CONSTRAINT "sales_leads_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES spanr.vehicle_listings(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: sales_leads sales_leads_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.sales_leads
    ADD CONSTRAINT "sales_leads_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: services services_templateId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.services
    ADD CONSTRAINT "services_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES spanr.service_templates(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: services services_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.services
    ADD CONSTRAINT "services_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: shift_clocks shift_clocks_staffId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.shift_clocks
    ADD CONSTRAINT "shift_clocks_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES spanr.staff_profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: shift_clocks shift_clocks_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.shift_clocks
    ADD CONSTRAINT "shift_clocks_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: staff_profiles staff_profiles_branchId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.staff_profiles
    ADD CONSTRAINT "staff_profiles_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES spanr.branches(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: staff_profiles staff_profiles_userId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.staff_profiles
    ADD CONSTRAINT "staff_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES spanr.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: staff_profiles staff_profiles_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.staff_profiles
    ADD CONSTRAINT "staff_profiles_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: staff_shifts staff_shifts_staffId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.staff_shifts
    ADD CONSTRAINT "staff_shifts_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES spanr.staff_profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: staff_shifts staff_shifts_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.staff_shifts
    ADD CONSTRAINT "staff_shifts_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: technician_stats technician_stats_staffProfileId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.technician_stats
    ADD CONSTRAINT "technician_stats_staffProfileId_fkey" FOREIGN KEY ("staffProfileId") REFERENCES spanr.staff_profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: technician_stats technician_stats_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.technician_stats
    ADD CONSTRAINT "technician_stats_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: trip_events trip_events_tripId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.trip_events
    ADD CONSTRAINT "trip_events_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES spanr.delivery_trips(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: vehicle_edit_logs vehicle_edit_logs_vehicleId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_edit_logs
    ADD CONSTRAINT "vehicle_edit_logs_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES spanr.vehicles(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: vehicle_handovers vehicle_handovers_driverId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_handovers
    ADD CONSTRAINT "vehicle_handovers_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES spanr.staff_profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: vehicle_handovers vehicle_handovers_jobId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_handovers
    ADD CONSTRAINT "vehicle_handovers_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES spanr.jobs(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: vehicle_handovers vehicle_handovers_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_handovers
    ADD CONSTRAINT "vehicle_handovers_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: vehicle_listings vehicle_listings_vehicleId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_listings
    ADD CONSTRAINT "vehicle_listings_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES spanr.vehicles(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: vehicle_listings vehicle_listings_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_listings
    ADD CONSTRAINT "vehicle_listings_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: vehicle_share_consents vehicle_share_consents_customerId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_share_consents
    ADD CONSTRAINT "vehicle_share_consents_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: vehicle_share_consents vehicle_share_consents_vehicleId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_share_consents
    ADD CONSTRAINT "vehicle_share_consents_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES spanr.vehicles(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: vehicle_share_consents vehicle_share_consents_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicle_share_consents
    ADD CONSTRAINT "vehicle_share_consents_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: vehicles vehicles_customerId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.vehicles
    ADD CONSTRAINT "vehicles_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES spanr.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: workshop_cancellation_policies workshop_cancellation_policies_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.workshop_cancellation_policies
    ADD CONSTRAINT "workshop_cancellation_policies_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: workshop_photos workshop_photos_branchId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.workshop_photos
    ADD CONSTRAINT "workshop_photos_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES spanr.branches(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: workshop_photos workshop_photos_workshopId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.workshop_photos
    ADD CONSTRAINT "workshop_photos_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES spanr.workshops(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: workshops workshops_leadId_fkey; Type: FK CONSTRAINT; Schema: spanr; Owner: -
--

ALTER TABLE ONLY spanr.workshops
    ADD CONSTRAINT "workshops_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES spanr.workshop_leads(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

\unrestrict kAvBTEHEcwbZULwN3LLmrUMgYyiGbf3FBa3lpxpYFHa7mj4DG4QC4wxwqTIAsoX


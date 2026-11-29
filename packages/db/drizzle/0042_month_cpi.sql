CREATE TABLE "month_cpi" (
	"currency" text NOT NULL,
	"month" text NOT NULL,
	"value" numeric(12, 4) NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "month_cpi_currency_month_pk" PRIMARY KEY("currency","month")
);

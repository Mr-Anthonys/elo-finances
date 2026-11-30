
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "accounts": {
                  Row: {
                    "archived": boolean,"brand": string | null,"closing_day": number | null,"created_at": string,"created_by_person_id": string,"credit_limit": number | null,"due_day": number | null,"household_id": string,"id": string,"indexer": string | null,"institution": string | null,"kind": string,"liquidity": string | null,"maturity_date": string | null,"name": string,"subtype": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"brand"?: string | null,"closing_day"?: number | null,"created_at"?: string,"created_by_person_id": string,"credit_limit"?: number | null,"due_day"?: number | null,"household_id": string,"id"?: string,"indexer"?: string | null,"institution"?: string | null,"kind": string,"liquidity"?: string | null,"maturity_date"?: string | null,"name": string,"subtype": string
                  }
                  Update: {
                    "archived"?: boolean,"brand"?: string | null,"closing_day"?: number | null,"created_at"?: string,"created_by_person_id"?: string,"credit_limit"?: number | null,"due_day"?: number | null,"household_id"?: string,"id"?: string,"indexer"?: string | null,"institution"?: string | null,"kind"?: string,"liquidity"?: string | null,"maturity_date"?: string | null,"name"?: string,"subtype"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "accounts_household_id_created_by_person_id_fkey"
      columns: ["household_id","created_by_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "accounts_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"auth_user_id": string | null,"created_at": string,"details": NonNullable<Json>,"entity": string,"entity_id": string | null,"household_id": string,"id": number,"person_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"auth_user_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"entity": string,"entity_id"?: string | null,"household_id": string,"id"?: never,"person_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"auth_user_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"entity"?: string,"entity_id"?: string | null,"household_id"?: string,"id"?: never,"person_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"bill_occurrences": {
                  Row: {
                    "cancel_reason": string | null,"category_id": string | null,"competence": string,"created_at": string,"description": string,"due_date": string,"expected_amount": number,"household_id": string,"id": string,"paid_amount": number | null,"paid_date": string | null,"payment_event_id": string | null,"responsible_person_id": string,"rule_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_reason"?: string | null,"category_id"?: string | null,"competence": string,"created_at"?: string,"description": string,"due_date": string,"expected_amount": number,"household_id": string,"id"?: string,"paid_amount"?: number | null,"paid_date"?: string | null,"payment_event_id"?: string | null,"responsible_person_id": string,"rule_id": string,"status"?: string
                  }
                  Update: {
                    "cancel_reason"?: string | null,"category_id"?: string | null,"competence"?: string,"created_at"?: string,"description"?: string,"due_date"?: string,"expected_amount"?: number,"household_id"?: string,"id"?: string,"paid_amount"?: number | null,"paid_date"?: string | null,"payment_event_id"?: string | null,"responsible_person_id"?: string,"rule_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bill_occurrences_household_id_category_id_fkey"
      columns: ["household_id","category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_occurrences_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bill_occurrences_household_id_payment_event_id_fkey"
      columns: ["household_id","payment_event_id"]
isOneToOne: false
      referencedRelation: "financial_events"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_occurrences_household_id_payment_event_id_fkey"
      columns: ["household_id","payment_event_id"]
isOneToOne: false
      referencedRelation: "v_transactions"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_occurrences_household_id_responsible_person_id_fkey"
      columns: ["household_id","responsible_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_occurrences_household_id_rule_id_fkey"
      columns: ["household_id","rule_id"]
isOneToOne: false
      referencedRelation: "bill_rules"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_occurrences_household_id_rule_id_fkey"
      columns: ["household_id","rule_id"]
isOneToOne: false
      referencedRelation: "v_bill_rules"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"bill_rules": {
                  Row: {
                    "category_id": string | null,"created_at": string,"created_by_person_id": string,"deleted_at": string | null,"description": string,"due_day": number,"end_month": string | null,"expected_amount": number,"household_id": string,"id": string,"paused": boolean,"paused_from": string | null,"preferred_account_id": string | null,"responsible_person_id": string,"start_month": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"created_at"?: string,"created_by_person_id": string,"deleted_at"?: string | null,"description": string,"due_day": number,"end_month"?: string | null,"expected_amount": number,"household_id": string,"id"?: string,"paused"?: boolean,"paused_from"?: string | null,"preferred_account_id"?: string | null,"responsible_person_id": string,"start_month": string,"updated_at"?: string
                  }
                  Update: {
                    "category_id"?: string | null,"created_at"?: string,"created_by_person_id"?: string,"deleted_at"?: string | null,"description"?: string,"due_day"?: number,"end_month"?: string | null,"expected_amount"?: number,"household_id"?: string,"id"?: string,"paused"?: boolean,"paused_from"?: string | null,"preferred_account_id"?: string | null,"responsible_person_id"?: string,"start_month"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bill_rules_household_id_category_id_fkey"
      columns: ["household_id","category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_rules_household_id_created_by_person_id_fkey"
      columns: ["household_id","created_by_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_rules_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bill_rules_household_id_preferred_account_id_fkey"
      columns: ["household_id","preferred_account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_rules_household_id_preferred_account_id_fkey"
      columns: ["household_id","preferred_account_id"]
isOneToOne: false
      referencedRelation: "v_accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_rules_household_id_responsible_person_id_fkey"
      columns: ["household_id","responsible_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"card_purchases": {
                  Row: {
                    "card_account_id": string,"category_id": string | null,"created_at": string,"created_by_person_id": string,"description": string,"first_invoice_month": string,"household_id": string,"id": string,"installments": number,"purchase_date": string,"reversal_reason": string | null,"reversed_at": string | null,"scope": string,"status": string,"total_amount": number
                  }
                  ComputedFields: never
                  Insert: {
                    "card_account_id": string,"category_id"?: string | null,"created_at"?: string,"created_by_person_id": string,"description": string,"first_invoice_month": string,"household_id": string,"id"?: string,"installments": number,"purchase_date": string,"reversal_reason"?: string | null,"reversed_at"?: string | null,"scope"?: string,"status"?: string,"total_amount": number
                  }
                  Update: {
                    "card_account_id"?: string,"category_id"?: string | null,"created_at"?: string,"created_by_person_id"?: string,"description"?: string,"first_invoice_month"?: string,"household_id"?: string,"id"?: string,"installments"?: number,"purchase_date"?: string,"reversal_reason"?: string | null,"reversed_at"?: string | null,"scope"?: string,"status"?: string,"total_amount"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "card_purchases_household_id_card_account_id_fkey"
      columns: ["household_id","card_account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "card_purchases_household_id_card_account_id_fkey"
      columns: ["household_id","card_account_id"]
isOneToOne: false
      referencedRelation: "v_accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "card_purchases_household_id_category_id_fkey"
      columns: ["household_id","category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "card_purchases_household_id_created_by_person_id_fkey"
      columns: ["household_id","created_by_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "card_purchases_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "archived": boolean,"created_at": string,"essential": boolean,"household_id": string,"icon": string,"id": string,"kind": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"created_at"?: string,"essential"?: boolean,"household_id": string,"icon"?: string,"id"?: string,"kind": string,"name": string
                  }
                  Update: {
                    "archived"?: boolean,"created_at"?: string,"essential"?: boolean,"household_id"?: string,"icon"?: string,"id"?: string,"kind"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "categories_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"financial_events": {
                  Row: {
                    "account_id": string,"amount": number,"auth_user_id": string | null,"beneficiary_person_id": string | null,"bill_occurrence_id": string | null,"card_purchase_id": string | null,"category_id": string | null,"competence": string | null,"counter_account_id": string | null,"created_at": string,"created_by_person_id": string,"description": string,"details": NonNullable<Json>,"event_date": string,"goal_id": string | null,"household_id": string,"id": string,"installment_count": number | null,"installment_number": number | null,"invoice_month": string | null,"kind": string,"payroll_id": string | null,"reversal_of": string | null,"reversal_reason": string | null,"reversed_at": string | null,"scope": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"amount": number,"auth_user_id"?: string | null,"beneficiary_person_id"?: string | null,"bill_occurrence_id"?: string | null,"card_purchase_id"?: string | null,"category_id"?: string | null,"competence"?: string | null,"counter_account_id"?: string | null,"created_at"?: string,"created_by_person_id": string,"description": string,"details"?: NonNullable<Json>,"event_date": string,"goal_id"?: string | null,"household_id": string,"id"?: string,"installment_count"?: number | null,"installment_number"?: number | null,"invoice_month"?: string | null,"kind": string,"payroll_id"?: string | null,"reversal_of"?: string | null,"reversal_reason"?: string | null,"reversed_at"?: string | null,"scope"?: string,"status"?: string
                  }
                  Update: {
                    "account_id"?: string,"amount"?: number,"auth_user_id"?: string | null,"beneficiary_person_id"?: string | null,"bill_occurrence_id"?: string | null,"card_purchase_id"?: string | null,"category_id"?: string | null,"competence"?: string | null,"counter_account_id"?: string | null,"created_at"?: string,"created_by_person_id"?: string,"description"?: string,"details"?: NonNullable<Json>,"event_date"?: string,"goal_id"?: string | null,"household_id"?: string,"id"?: string,"installment_count"?: number | null,"installment_number"?: number | null,"invoice_month"?: string | null,"kind"?: string,"payroll_id"?: string | null,"reversal_of"?: string | null,"reversal_reason"?: string | null,"reversed_at"?: string | null,"scope"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "financial_events_bill_fk"
      columns: ["household_id","bill_occurrence_id"]
isOneToOne: false
      referencedRelation: "bill_occurrences"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_bill_fk"
      columns: ["household_id","bill_occurrence_id"]
isOneToOne: false
      referencedRelation: "v_bill_occurrences"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_card_purchase_fk"
      columns: ["household_id","card_purchase_id"]
isOneToOne: false
      referencedRelation: "card_purchases"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_card_purchase_fk"
      columns: ["household_id","card_purchase_id"]
isOneToOne: false
      referencedRelation: "v_card_purchases"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_goal_fk"
      columns: ["household_id","goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_goal_fk"
      columns: ["household_id","goal_id"]
isOneToOne: false
      referencedRelation: "v_goals"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_account_id_fkey"
      columns: ["household_id","account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_account_id_fkey"
      columns: ["household_id","account_id"]
isOneToOne: false
      referencedRelation: "v_accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_beneficiary_person_id_fkey"
      columns: ["household_id","beneficiary_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_category_id_fkey"
      columns: ["household_id","category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_counter_account_id_fkey"
      columns: ["household_id","counter_account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_counter_account_id_fkey"
      columns: ["household_id","counter_account_id"]
isOneToOne: false
      referencedRelation: "v_accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_created_by_person_id_fkey"
      columns: ["household_id","created_by_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_events_household_id_reversal_of_fkey"
      columns: ["household_id","reversal_of"]
isOneToOne: false
      referencedRelation: "financial_events"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_reversal_of_fkey"
      columns: ["household_id","reversal_of"]
isOneToOne: false
      referencedRelation: "v_transactions"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_payroll_fk"
      columns: ["household_id","payroll_id"]
isOneToOne: false
      referencedRelation: "payrolls"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_payroll_fk"
      columns: ["household_id","payroll_id"]
isOneToOne: false
      referencedRelation: "v_payrolls"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"goal_allocations": {
                  Row: {
                    "account_id": string,"allocation_date": string,"amount": number,"created_at": string,"created_by_person_id": string,"event_id": string | null,"goal_id": string,"household_id": string,"id": number,"kind": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"allocation_date": string,"amount": number,"created_at"?: string,"created_by_person_id": string,"event_id"?: string | null,"goal_id": string,"household_id": string,"id"?: never,"kind": string
                  }
                  Update: {
                    "account_id"?: string,"allocation_date"?: string,"amount"?: number,"created_at"?: string,"created_by_person_id"?: string,"event_id"?: string | null,"goal_id"?: string,"household_id"?: string,"id"?: never,"kind"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goal_allocations_household_id_account_id_fkey"
      columns: ["household_id","account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "goal_allocations_household_id_account_id_fkey"
      columns: ["household_id","account_id"]
isOneToOne: false
      referencedRelation: "v_accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "goal_allocations_household_id_created_by_person_id_fkey"
      columns: ["household_id","created_by_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "goal_allocations_household_id_event_id_fkey"
      columns: ["household_id","event_id"]
isOneToOne: false
      referencedRelation: "financial_events"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "goal_allocations_household_id_event_id_fkey"
      columns: ["household_id","event_id"]
isOneToOne: false
      referencedRelation: "v_transactions"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "goal_allocations_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goal_allocations_household_id_goal_id_fkey"
      columns: ["household_id","goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "goal_allocations_household_id_goal_id_fkey"
      columns: ["household_id","goal_id"]
isOneToOne: false
      referencedRelation: "v_goals"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "created_at": string,"debt_balance": number | null,"debt_rate": number | null,"debt_rate_unit": string | null,"debt_term_months": number | null,"household_id": string,"id": string,"kind": string,"name": string,"priority": number,"reason": string | null,"status": string,"target_amount": number,"target_date": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"debt_balance"?: number | null,"debt_rate"?: number | null,"debt_rate_unit"?: string | null,"debt_term_months"?: number | null,"household_id": string,"id"?: string,"kind": string,"name": string,"priority"?: number,"reason"?: string | null,"status"?: string,"target_amount": number,"target_date": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"debt_balance"?: number | null,"debt_rate"?: number | null,"debt_rate_unit"?: string | null,"debt_term_months"?: number | null,"household_id"?: string,"id"?: string,"kind"?: string,"name"?: string,"priority"?: number,"reason"?: string | null,"status"?: string,"target_amount"?: number,"target_date"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goals_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"household_holidays": {
                  Row: {
                    "created_at": string,"date": string,"household_id": string,"id": string,"name": string,"scope": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date": string,"household_id": string,"id"?: string,"name": string,"scope": string
                  }
                  Update: {
                    "created_at"?: string,"date"?: string,"household_id"?: string,"id"?: string,"name"?: string,"scope"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_holidays_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"household_people": {
                  Row: {
                    "created_at": string,"household_id": string,"id": string,"name": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"household_id": string,"id"?: string,"name": string,"position": number
                  }
                  Update: {
                    "created_at"?: string,"household_id"?: string,"id"?: string,"name"?: string,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_people_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"households": {
                  Row: {
                    "city": string,"created_at": string,"currency": string,"id": string,"is_demo": boolean,"name": string | null,"owner_user_id": string,"preferences": NonNullable<Json>,"start_date": string,"state": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"created_at"?: string,"currency"?: string,"id"?: string,"is_demo"?: boolean,"name"?: string | null,"owner_user_id": string,"preferences"?: NonNullable<Json>,"start_date": string,"state": string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "city"?: string,"created_at"?: string,"currency"?: string,"id"?: string,"is_demo"?: boolean,"name"?: string | null,"owner_user_id"?: string,"preferences"?: NonNullable<Json>,"start_date"?: string,"state"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ledger_entries": {
                  Row: {
                    "account_id": string,"amount": number,"entry_date": string,"event_id": string,"household_id": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"amount": number,"entry_date": string,"event_id": string,"household_id": string,"id"?: never
                  }
                  Update: {
                    "account_id"?: string,"amount"?: number,"entry_date"?: string,"event_id"?: string,"household_id"?: string,"id"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "ledger_entries_household_id_account_id_fkey"
      columns: ["household_id","account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "ledger_entries_household_id_account_id_fkey"
      columns: ["household_id","account_id"]
isOneToOne: false
      referencedRelation: "v_accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "ledger_entries_household_id_event_id_fkey"
      columns: ["household_id","event_id"]
isOneToOne: false
      referencedRelation: "financial_events"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "ledger_entries_household_id_event_id_fkey"
      columns: ["household_id","event_id"]
isOneToOne: false
      referencedRelation: "v_transactions"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "ledger_entries_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"market_observations": {
                  Row: {
                    "fetched_at": string,"ref_date": string,"series_code": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "fetched_at"?: string,"ref_date": string,"series_code": string,"value": number
                  }
                  Update: {
                    "fetched_at"?: string,"ref_date"?: string,"series_code"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "market_observations_series_code_fkey"
      columns: ["series_code"]
isOneToOne: false
      referencedRelation: "market_series"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "market_observations_series_code_fkey"
      columns: ["series_code"]
isOneToOne: false
      referencedRelation: "v_market_latest"
      referencedColumns: ["code"]
    }
                  ]
                },"market_series": {
                  Row: {
                    "active": boolean,"code": string,"description": string,"name": string,"periodicity": string,"provider": string,"provider_series_id": number,"source_url": string,"unit": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"code": string,"description": string,"name": string,"periodicity": string,"provider"?: string,"provider_series_id": number,"source_url": string,"unit": string
                  }
                  Update: {
                    "active"?: boolean,"code"?: string,"description"?: string,"name"?: string,"periodicity"?: string,"provider"?: string,"provider_series_id"?: number,"source_url"?: string,"unit"?: string
                  }
                  Relationships: [
                    
                  ]
                },"market_sync_runs": {
                  Row: {
                    "details": NonNullable<Json>,"finished_at": string | null,"id": number,"run_key": string | null,"started_at": string,"status": string,"trigger": string
                  }
                  ComputedFields: never
                  Insert: {
                    "details"?: NonNullable<Json>,"finished_at"?: string | null,"id"?: never,"run_key"?: string | null,"started_at"?: string,"status"?: string,"trigger": string
                  }
                  Update: {
                    "details"?: NonNullable<Json>,"finished_at"?: string | null,"id"?: never,"run_key"?: string | null,"started_at"?: string,"status"?: string,"trigger"?: string
                  }
                  Relationships: [
                    
                  ]
                },"operation_keys": {
                  Row: {
                    "created_at": string,"household_id": string,"key": string,"operation": string,"request_hash": string,"result": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"household_id": string,"key": string,"operation": string,"request_hash": string,"result"?: Json | null
                  }
                  Update: {
                    "created_at"?: string,"household_id"?: string,"key"?: string,"operation"?: string,"request_hash"?: string,"result"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "operation_keys_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"payrolls": {
                  Row: {
                    "adjustment_reason": string | null,"competence": string,"contract_id": string | null,"created_at": string,"created_by_person_id": string,"effective_pay_date": string | null,"expected_pay_date": string,"fgts": number,"household_id": string,"id": string,"inss": number,"irrf": number,"lines": NonNullable<Json>,"net": number,"params": NonNullable<Json>,"pay_date_reason": string | null,"person_id": string,"receipt_event_id": string | null,"received_amount": number | null,"status": string,"total_deductions": number,"total_earnings": number,"updated_at": string,"warnings": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "adjustment_reason"?: string | null,"competence": string,"contract_id"?: string | null,"created_at"?: string,"created_by_person_id": string,"effective_pay_date"?: string | null,"expected_pay_date": string,"fgts"?: number,"household_id": string,"id"?: string,"inss": number,"irrf": number,"lines": NonNullable<Json>,"net": number,"params"?: NonNullable<Json>,"pay_date_reason"?: string | null,"person_id": string,"receipt_event_id"?: string | null,"received_amount"?: number | null,"status"?: string,"total_deductions": number,"total_earnings": number,"updated_at"?: string,"warnings"?: NonNullable<Json>
                  }
                  Update: {
                    "adjustment_reason"?: string | null,"competence"?: string,"contract_id"?: string | null,"created_at"?: string,"created_by_person_id"?: string,"effective_pay_date"?: string | null,"expected_pay_date"?: string,"fgts"?: number,"household_id"?: string,"id"?: string,"inss"?: number,"irrf"?: number,"lines"?: NonNullable<Json>,"net"?: number,"params"?: NonNullable<Json>,"pay_date_reason"?: string | null,"person_id"?: string,"receipt_event_id"?: string | null,"received_amount"?: number | null,"status"?: string,"total_deductions"?: number,"total_earnings"?: number,"updated_at"?: string,"warnings"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "payrolls_household_id_contract_id_fkey"
      columns: ["household_id","contract_id"]
isOneToOne: false
      referencedRelation: "salary_contracts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "payrolls_household_id_contract_id_fkey"
      columns: ["household_id","contract_id"]
isOneToOne: false
      referencedRelation: "v_salary_contracts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "payrolls_household_id_created_by_person_id_fkey"
      columns: ["household_id","created_by_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "payrolls_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payrolls_household_id_person_id_fkey"
      columns: ["household_id","person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "payrolls_household_id_receipt_event_id_fkey"
      columns: ["household_id","receipt_event_id"]
isOneToOne: false
      referencedRelation: "financial_events"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "payrolls_household_id_receipt_event_id_fkey"
      columns: ["household_id","receipt_event_id"]
isOneToOne: false
      referencedRelation: "v_transactions"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"salary_contracts": {
                  Row: {
                    "account_id": string | null,"active": boolean,"created_at": string,"created_by_person_id": string,"dependents": number,"earnings": NonNullable<Json>,"fgts_rate": number,"gross": number,"health_plan": number,"household_id": string,"id": string,"kind": string,"label": string | null,"mode": string,"other_deductions": NonNullable<Json>,"pay_day": number | null,"pay_rule": string,"person_id": string,"replaced_at": string | null,"transport_voucher": number
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"active"?: boolean,"created_at"?: string,"created_by_person_id": string,"dependents"?: number,"earnings"?: NonNullable<Json>,"fgts_rate"?: number,"gross": number,"health_plan"?: number,"household_id": string,"id"?: string,"kind": string,"label"?: string | null,"mode"?: string,"other_deductions"?: NonNullable<Json>,"pay_day"?: number | null,"pay_rule"?: string,"person_id": string,"replaced_at"?: string | null,"transport_voucher"?: number
                  }
                  Update: {
                    "account_id"?: string | null,"active"?: boolean,"created_at"?: string,"created_by_person_id"?: string,"dependents"?: number,"earnings"?: NonNullable<Json>,"fgts_rate"?: number,"gross"?: number,"health_plan"?: number,"household_id"?: string,"id"?: string,"kind"?: string,"label"?: string | null,"mode"?: string,"other_deductions"?: NonNullable<Json>,"pay_day"?: number | null,"pay_rule"?: string,"person_id"?: string,"replaced_at"?: string | null,"transport_voucher"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "salary_contracts_household_id_account_id_fkey"
      columns: ["household_id","account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "salary_contracts_household_id_account_id_fkey"
      columns: ["household_id","account_id"]
isOneToOne: false
      referencedRelation: "v_accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "salary_contracts_household_id_created_by_person_id_fkey"
      columns: ["household_id","created_by_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "salary_contracts_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "salary_contracts_household_id_person_id_fkey"
      columns: ["household_id","person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    }
                  ]
                }
          }
          Views: {
            "v_accounts": {
                  Row: {
                    "allocated": string | null,"archived": boolean,"balance": string | null,"balance_today": string | null,"brand": string | null,"closing_day": number | null,"created_at": string,"credit_limit": string | null,"due_day": number | null,"household_id": string,"id": string,"indexer": string | null,"institution": string | null,"kind": string,"last_valuation_date": string | null,"last_valuation_source": string | null,"liquidity": string | null,"maturity_date": string | null,"name": string,"net_contributed": string | null,"subtype": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "accounts_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"v_bill_occurrences": {
                  Row: {
                    "cancel_reason": string | null,"category_icon": string | null,"category_id": string | null,"category_name": string | null,"competence": string | null,"description": string,"display_status": string | null,"due_date": string,"expected_amount": string | null,"household_id": string,"id": string,"paid_amount": string | null,"paid_date": string | null,"payment_event_id": string | null,"preferred_account_id": string | null,"responsible_person_id": string,"rule_id": string,"status": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "bill_occurrences_household_id_category_id_fkey"
      columns: ["household_id","category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_occurrences_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bill_occurrences_household_id_payment_event_id_fkey"
      columns: ["household_id","payment_event_id"]
isOneToOne: false
      referencedRelation: "financial_events"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_occurrences_household_id_payment_event_id_fkey"
      columns: ["household_id","payment_event_id"]
isOneToOne: false
      referencedRelation: "v_transactions"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_occurrences_household_id_responsible_person_id_fkey"
      columns: ["household_id","responsible_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_occurrences_household_id_rule_id_fkey"
      columns: ["household_id","rule_id"]
isOneToOne: false
      referencedRelation: "bill_rules"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_occurrences_household_id_rule_id_fkey"
      columns: ["household_id","rule_id"]
isOneToOne: false
      referencedRelation: "v_bill_rules"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"v_bill_rules": {
                  Row: {
                    "category_id": string | null,"created_at": string,"description": string,"due_day": number,"end_month": string | null,"expected_amount": string | null,"household_id": string,"id": string,"paused": boolean,"preferred_account_id": string | null,"responsible_person_id": string,"start_month": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "category_id"?: string | null,"created_at"?: string | null,"description"?: string | null,"due_day"?: number | null,"end_month"?: never,"expected_amount"?: never,"household_id"?: string | null,"id"?: string | null,"paused"?: boolean | null,"preferred_account_id"?: string | null,"responsible_person_id"?: string | null,"start_month"?: never
                         }
                        Update: {
                           "category_id"?: string | null,"created_at"?: string | null,"description"?: string | null,"due_day"?: number | null,"end_month"?: never,"expected_amount"?: never,"household_id"?: string | null,"id"?: string | null,"paused"?: boolean | null,"preferred_account_id"?: string | null,"responsible_person_id"?: string | null,"start_month"?: never
                         }
                        Relationships: [
                    {
      foreignKeyName: "bill_rules_household_id_category_id_fkey"
      columns: ["household_id","category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_rules_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bill_rules_household_id_preferred_account_id_fkey"
      columns: ["household_id","preferred_account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_rules_household_id_preferred_account_id_fkey"
      columns: ["household_id","preferred_account_id"]
isOneToOne: false
      referencedRelation: "v_accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "bill_rules_household_id_responsible_person_id_fkey"
      columns: ["household_id","responsible_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"v_card_purchases": {
                  Row: {
                    "card_account_id": string,"card_name": string,"category_icon": string | null,"category_id": string | null,"category_name": string | null,"created_at": string,"created_by_person_id": string,"description": string,"first_invoice_month": string | null,"household_id": string,"id": string,"installments": number,"purchase_date": string,"reversal_reason": string | null,"scope": string,"status": string,"total_amount": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "card_purchases_household_id_card_account_id_fkey"
      columns: ["household_id","card_account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "card_purchases_household_id_card_account_id_fkey"
      columns: ["household_id","card_account_id"]
isOneToOne: false
      referencedRelation: "v_accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "card_purchases_household_id_category_id_fkey"
      columns: ["household_id","category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "card_purchases_household_id_created_by_person_id_fkey"
      columns: ["household_id","created_by_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "card_purchases_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"v_goals": {
                  Row: {
                    "allocated": string | null,"allocations": Json | null,"covered": string | null,"created_at": string,"debt_balance": string | null,"debt_rate": string | null,"debt_rate_unit": string | null,"debt_term_months": number | null,"household_id": string,"id": string,"kind": string,"name": string,"priority": number,"reason": string | null,"status": string,"target_amount": string | null,"target_date": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "goals_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"v_market_latest": {
                  Row: {
                    "code": string,"description": string,"fetched_at": string | null,"last_run": Json | null,"name": string,"periodicity": string,"provider": string,"ref_date": string | null,"source_url": string,"unit": string,"value": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_payrolls": {
                  Row: {
                    "adjustment_reason": string | null,"competence": string | null,"contract_id": string | null,"created_at": string,"effective_pay_date": string | null,"expected_pay_date": string,"fgts": string | null,"household_id": string,"id": string,"inss": string | null,"irrf": string | null,"lines": NonNullable<Json>,"net": string | null,"params": NonNullable<Json>,"pay_date_reason": string | null,"person_id": string,"receipt_event_id": string | null,"received_amount": string | null,"status": string,"total_deductions": string | null,"total_earnings": string | null,"warnings": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                           "adjustment_reason"?: string | null,"competence"?: never,"contract_id"?: string | null,"created_at"?: string | null,"effective_pay_date"?: string | null,"expected_pay_date"?: string | null,"fgts"?: never,"household_id"?: string | null,"id"?: string | null,"inss"?: never,"irrf"?: never,"lines"?: Json | null,"net"?: never,"params"?: Json | null,"pay_date_reason"?: string | null,"person_id"?: string | null,"receipt_event_id"?: string | null,"received_amount"?: never,"status"?: string | null,"total_deductions"?: never,"total_earnings"?: never,"warnings"?: Json | null
                         }
                        Update: {
                           "adjustment_reason"?: string | null,"competence"?: never,"contract_id"?: string | null,"created_at"?: string | null,"effective_pay_date"?: string | null,"expected_pay_date"?: string | null,"fgts"?: never,"household_id"?: string | null,"id"?: string | null,"inss"?: never,"irrf"?: never,"lines"?: Json | null,"net"?: never,"params"?: Json | null,"pay_date_reason"?: string | null,"person_id"?: string | null,"receipt_event_id"?: string | null,"received_amount"?: never,"status"?: string | null,"total_deductions"?: never,"total_earnings"?: never,"warnings"?: Json | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "payrolls_household_id_contract_id_fkey"
      columns: ["household_id","contract_id"]
isOneToOne: false
      referencedRelation: "salary_contracts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "payrolls_household_id_contract_id_fkey"
      columns: ["household_id","contract_id"]
isOneToOne: false
      referencedRelation: "v_salary_contracts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "payrolls_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payrolls_household_id_person_id_fkey"
      columns: ["household_id","person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "payrolls_household_id_receipt_event_id_fkey"
      columns: ["household_id","receipt_event_id"]
isOneToOne: false
      referencedRelation: "financial_events"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "payrolls_household_id_receipt_event_id_fkey"
      columns: ["household_id","receipt_event_id"]
isOneToOne: false
      referencedRelation: "v_transactions"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"v_salary_contracts": {
                  Row: {
                    "account_id": string | null,"active": boolean,"created_at": string,"dependents": number,"earnings": NonNullable<Json>,"fgts_rate": string | null,"gross": string | null,"health_plan": string | null,"household_id": string,"id": string,"kind": string,"label": string | null,"mode": string,"other_deductions": NonNullable<Json>,"pay_day": number | null,"pay_rule": string,"person_id": string,"transport_voucher": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "account_id"?: string | null,"active"?: boolean | null,"created_at"?: string | null,"dependents"?: number | null,"earnings"?: Json | null,"fgts_rate"?: never,"gross"?: never,"health_plan"?: never,"household_id"?: string | null,"id"?: string | null,"kind"?: string | null,"label"?: string | null,"mode"?: string | null,"other_deductions"?: Json | null,"pay_day"?: number | null,"pay_rule"?: string | null,"person_id"?: string | null,"transport_voucher"?: never
                         }
                        Update: {
                           "account_id"?: string | null,"active"?: boolean | null,"created_at"?: string | null,"dependents"?: number | null,"earnings"?: Json | null,"fgts_rate"?: never,"gross"?: never,"health_plan"?: never,"household_id"?: string | null,"id"?: string | null,"kind"?: string | null,"label"?: string | null,"mode"?: string | null,"other_deductions"?: Json | null,"pay_day"?: number | null,"pay_rule"?: string | null,"person_id"?: string | null,"transport_voucher"?: never
                         }
                        Relationships: [
                    {
      foreignKeyName: "salary_contracts_household_id_account_id_fkey"
      columns: ["household_id","account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "salary_contracts_household_id_account_id_fkey"
      columns: ["household_id","account_id"]
isOneToOne: false
      referencedRelation: "v_accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "salary_contracts_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "salary_contracts_household_id_person_id_fkey"
      columns: ["household_id","person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"v_transactions": {
                  Row: {
                    "account_id": string,"account_kind": string | null,"account_name": string | null,"amount": string | null,"beneficiary_person_id": string | null,"bill_occurrence_id": string | null,"card_purchase_id": string | null,"category_icon": string | null,"category_id": string | null,"category_name": string | null,"competence": string | null,"counter_account_id": string | null,"counter_account_name": string | null,"created_at": string,"created_by_person_id": string,"description": string,"details": NonNullable<Json>,"event_date": string,"goal_id": string | null,"household_id": string,"id": string,"installment_count": number | null,"installment_number": number | null,"invoice_month": string | null,"kind": string,"payroll_id": string | null,"reversal_of": string | null,"reversal_reason": string | null,"scope": string,"status": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "financial_events_bill_fk"
      columns: ["household_id","bill_occurrence_id"]
isOneToOne: false
      referencedRelation: "bill_occurrences"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_bill_fk"
      columns: ["household_id","bill_occurrence_id"]
isOneToOne: false
      referencedRelation: "v_bill_occurrences"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_card_purchase_fk"
      columns: ["household_id","card_purchase_id"]
isOneToOne: false
      referencedRelation: "card_purchases"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_card_purchase_fk"
      columns: ["household_id","card_purchase_id"]
isOneToOne: false
      referencedRelation: "v_card_purchases"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_goal_fk"
      columns: ["household_id","goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_goal_fk"
      columns: ["household_id","goal_id"]
isOneToOne: false
      referencedRelation: "v_goals"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_account_id_fkey"
      columns: ["household_id","account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_account_id_fkey"
      columns: ["household_id","account_id"]
isOneToOne: false
      referencedRelation: "v_accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_beneficiary_person_id_fkey"
      columns: ["household_id","beneficiary_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_category_id_fkey"
      columns: ["household_id","category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_counter_account_id_fkey"
      columns: ["household_id","counter_account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_counter_account_id_fkey"
      columns: ["household_id","counter_account_id"]
isOneToOne: false
      referencedRelation: "v_accounts"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_created_by_person_id_fkey"
      columns: ["household_id","created_by_person_id"]
isOneToOne: false
      referencedRelation: "household_people"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_events_household_id_reversal_of_fkey"
      columns: ["household_id","reversal_of"]
isOneToOne: false
      referencedRelation: "financial_events"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_household_id_reversal_of_fkey"
      columns: ["household_id","reversal_of"]
isOneToOne: false
      referencedRelation: "v_transactions"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_payroll_fk"
      columns: ["household_id","payroll_id"]
isOneToOne: false
      referencedRelation: "payrolls"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "financial_events_payroll_fk"
      columns: ["household_id","payroll_id"]
isOneToOne: false
      referencedRelation: "v_payrolls"
      referencedColumns: ["household_id","id"]
    }
                  ]
                }
          }
          Functions: {
            "allocate_goal":
{ Args: { "p": Json,"p_goal": string,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"anticipate_card_installments":
{ Args: { "p": Json,"p_idempotency_key": string,"p_purchase": string,"p_request_hash": string }; Returns: Json
                           },
"cancel_payroll":
{ Args: { "p_id": string,"p_person": string }; Returns: Json
                           },
"card_first_invoice_preview":
{ Args: { "p_closing": number,"p_due": number,"p_purchase": string }; Returns: Json
                           },
"card_invoices":
{ Args: { "p_card"?: string,"p_from": string,"p_to": string }; Returns: Json
                           },
"complete_onboarding":
{ Args: { "p": Json }; Returns: Json
                           },
"create_account":
{ Args: { "p": Json,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"create_bill_rule":
{ Args: { "p": Json,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"create_card_purchase":
{ Args: { "p": Json,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"create_credit_card":
{ Args: { "p": Json,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"create_transaction":
{ Args: { "p": Json,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"dashboard_summary":
{ Args: { "p_month": string,"p_person"?: string }; Returns: Json
                           },
"delete_bill":
{ Args: { "p": Json,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"ensure_bill_occurrences":
{ Args: { "p_from": string,"p_to": string }; Returns: number
                           },
"monthly_totals":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"pay_bill_occurrence":
{ Args: { "p": Json,"p_id": string,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"pay_card_invoice":
{ Args: { "p": Json,"p_card": string,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"receive_payroll":
{ Args: { "p": Json,"p_id": string,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"record_valuation":
{ Args: { "p": Json,"p_account": string,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"reverse_card_purchase":
{ Args: { "p_id": string,"p_idempotency_key": string,"p_person": string,"p_reason": string,"p_request_hash": string }; Returns: Json
                           },
"reverse_transaction":
{ Args: { "p_id": string,"p_idempotency_key": string,"p_person": string,"p_reason": string,"p_request_hash": string }; Returns: Json
                           },
"save_payroll":
{ Args: { "p": Json,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"save_salary_contract":
{ Args: { "p": Json,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"update_bill_occurrence":
{ Args: { "p": Json,"p_id": string,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"update_bill_rule":
{ Args: { "p": Json,"p_id": string,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           },
"update_transaction":
{ Args: { "p": Json,"p_id": string,"p_idempotency_key": string,"p_request_hash": string }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const

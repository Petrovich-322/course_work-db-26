
Декларативний опис діаграми згенеровано ШІ на основі, XML коду діаграми яку я завантажив з `draw.io` з власноруч створеної діаграми

---

```mermaid
erDiagram
    Category {
        INT category_id PK "generated always as identity"
        VARCHAR(100) name "NOT NULL"
    }

    Brand {
        INT brand_id PK "generated always as identity"
        VARCHAR(100) name "NOT NULL"
    }

    City {
        INT city_id PK "generated always as identity"
        VARCHAR(100) name "NOT NULL, UNIQUE"
    }

    Supplier {
        INT supplier_id PK "generated always as identity"
        VARCHAR(100) name "NOT NULL"
        VARCHAR(25) phone
        VARCHAR(100) email
        TEXT description
    }

    Product {
        INT product_id PK "generated always as identity"
        INT category_id FK
        VARCHAR(100) name "NOT NULL"
        INT brand_id FK
        VARCHAR(100) sku "UNIQUE, NOT NULL"
        VARCHAR(50) barcode "UNIQUE, NOT NULL"
        INT min_age "DEFAULT 0, CHECK >= 0, NOT NULL"
        DECIMAL(10,2) price "DEFAULT 0, CHECK >= 0, NOT NULL"
        TEXT description "NOT NULL"
    }

    Location {
        INT location_id PK "generated always as identity"
        VARCHAR(100) name "NOT NULL"
        ENUM type "STORE, WAREHOUSE | NOT NULL, DEFAULT WAREHOUSE"
        INT city_id FK "NOT NULL"
        VARCHAR(200) street_address "NOT NULL"
        ENUM status "CLOSED, WORKING, DESTROYED | NOT NULL, DEFAULT CLOSED"
    }

    Users {
        INT user_id PK "generated always as identity"
        INT location_id FK
        VARCHAR(100) name "NOT NULL"
        VARCHAR(200) pass_hash "NOT NULL"
        VARCHAR(100) email
        ENUM role "ADMIN, CASHIER, WAREHOUSE WORKER, STORE MANAGER | NOT NULL"
        ENUM state "WORKING, NOT WORKING, DISMISSED | NOT NULL"
        VARCHAR(25) phone
    }

    Stock {
        INT product_id PK, FK "NOT NULL"
        INT location_id PK, FK "NOT NULL"
        INT quantity "NOT NULL"
    }

    Product_supplier {
        INT supplier_id PK, FK "NOT NULL"
        INT product_id PK, FK "NOT NULL"
    }

    Supply_order {
        INT supply_order_id PK "generated always as identity"
        INT supplier_id FK
        INT location_id FK "NOT NULL"
        INT user_id FK "NOT NULL"
        INT product_id FK "NOT NULL"
        INT quantity "DEFAULT 0, CHECK >= 0, NOT NULL"
        TIMESTAMP date "DEFAULT NOW(), NOT NULL"
        INT source_location_id FK
        ENUM status "pending, delivering, delivered, cancelled | NOT NULL"
    }

    Category ||--o{ Product : "has"
    Brand |o--o{ Product : "produces"
    City |o--o{ Location : "contains"
    Location |o--o{ Users : "employs"
    Product ||--o{ Stock : "tracked_in"
    Location ||--o{ Stock : "holds"
    Supplier ||--o{ Product_supplier : "supplies"
    Product ||--o{ Product_supplier : "supplied_by"
    Supplier ||--o{ Supply_order : "fulfills"
    Location ||--o{ Supply_order : "destination"
    Location ||--o{ Supply_order : "source"
    Users ||--o{ Supply_order : "creates"
    Product |o--o{ Supply_order : "ordered_in"

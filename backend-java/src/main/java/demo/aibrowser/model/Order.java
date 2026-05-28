package demo.aibrowser.model;

import java.math.BigDecimal;

public class Order {
    private String id;
    private String customerName;
    private String status;
    private BigDecimal amount;
    private String createdAt;

    public Order() {
    }

    public Order(String id, String customerName, String status, BigDecimal amount, String createdAt) {
        this.id = id;
        this.customerName = customerName;
        this.status = status;
        this.amount = amount;
        this.createdAt = createdAt;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getCustomerName() {
        return customerName;
    }

    public void setCustomerName(String customerName) {
        this.customerName = customerName;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    public String getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(String createdAt) {
        this.createdAt = createdAt;
    }
}


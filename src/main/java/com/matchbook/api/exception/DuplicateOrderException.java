package com.matchbook.api.exception;

/**
 * Thrown when a client attempts to submit an order with an ID that already exists.
 */
public class DuplicateOrderException extends RuntimeException {

    public DuplicateOrderException(long orderId) {
        super("Order ID " + orderId + " already exists.");
    }
}
